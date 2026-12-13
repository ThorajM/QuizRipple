import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SchoolAccount from './SchoolAccount';
import { schoolRequest } from '../../shared/schoolApi';

const originalFetch = global.fetch;
beforeEach(() => {
  localStorage.setItem('authToken', 'original-session');
  global.fetch = jest.fn();
});
afterEach(() => {
  localStorage.removeItem('authToken');
  global.fetch = originalFetch;
});

const fill = () => {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'OldPassword123!' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewPassword123!' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewPassword123!' } });
};

test('school password changes preserve errors, retry explicitly and use the renewed session for later requests', async () => {
  global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'Current password is incorrect' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'renewed-session' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) });
  render(<SchoolAccount />);
  fill();
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect');
  expect(localStorage.getItem('authToken')).toBe('original-session');
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'CorrectPassword123!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(await screen.findByRole('status')).toHaveTextContent('other sessions are signed out');
  expect(screen.getByLabelText('Current password')).toHaveValue('');
  expect(localStorage.getItem('authToken')).toBe('renewed-session');
  await schoolRequest('/api/school/me');
  expect(global.fetch.mock.calls[2][1].headers.Authorization).toBe('Bearer renewed-session');
});

test('a late password response cannot restore authentication after sign-out', async () => {
  let release;
  global.fetch.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  render(<SchoolAccount />);
  fill();
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  localStorage.removeItem('authToken');
  await act(async () => release({ ok: true, json: async () => ({ token: 'must-not-restore-session' }) }));
  expect(await screen.findByRole('alert')).toHaveTextContent('your session changed during the request');
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('an interrupted password request explains the uncertain outcome instead of claiming no change', async () => {
  global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  render(<SchoolAccount />);
  fill();
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('It may have completed. Sign in with the new password');
  expect(localStorage.getItem('authToken')).toBe('original-session');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
