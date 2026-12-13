import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import SessionGate from './SessionGate';

jest.mock('react-router-dom', () => ({ Navigate: ({ to }) => <p>Redirect: {to}</p> }), { virtual: true });
const originalFetch = global.fetch;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('authToken', 'saved-session');
  global.fetch = jest.fn();
});
afterEach(() => { global.fetch = originalFetch; localStorage.clear(); });
const renderGate = () => render(<SessionGate><h1>School workspace</h1></SessionGate>);

test.each(['network', 'server'])('temporary %s failure preserves sign-in and retries without showing private content', async failure => {
  if (failure === 'network') global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  else global.fetch.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ message: 'School temporarily unavailable' }) });
  global.fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ valid: true, user: { _id: 'teacher', role: 'teacher' } }) });
  renderGate();
  await screen.findByRole('alert');
  expect(localStorage.getItem('authToken')).toBe('saved-session');
  expect(screen.queryByText('Redirect: /signin')).not.toBeInTheDocument();
  expect(screen.queryByText('School workspace')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('School workspace')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('user')).role).toBe('teacher');
});

test('a revoked session is removed and redirects to sign-in', async () => {
  global.fetch.mockResolvedValueOnce({ ok: false, status: 401 });
  renderGate();
  expect(await screen.findByText('Redirect: /signin')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
});

test('an old unauthorized response cannot clear a renewed session', async () => {
  let release;
  global.fetch.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ valid: true, user: { role: 'parent' } }) });
  renderGate();
  localStorage.setItem('authToken', 'renewed-session');
  await act(async () => release({ ok: false, status: 401 }));
  expect(await screen.findByText('School workspace')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBe('renewed-session');
  expect(global.fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer renewed-session');
});
