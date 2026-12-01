import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import EmailVerification from './EmailVerification';

let mockParams = {};
jest.mock('react-router-dom', () => ({
  useParams: () => mockParams,
  Link: ({ to, children }) => <a href={to}>{children}</a>
}), { virtual: true });

const originalFetch = global.fetch;
beforeEach(() => {
  mockParams = {};
  global.fetch = jest.fn();
});
afterEach(() => { global.fetch = originalFetch; });

test('verification requests use the account credentials, show conditional delivery and enforce a resend cooldown', async () => {
  const message = 'If the credentials match an account needing verification, check your email and spam folder.';
  global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ message }) });
  render(<EmailVerification />);
  fireEvent.change(screen.getByLabelText('Account email'), { target: { value: 'school@example.invalid' } });
  fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'SchoolPassword123!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send verification link' }));
  expect(await screen.findByRole('status')).toHaveTextContent(message);
  expect(screen.getByLabelText('Account password')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Request another link in 60s' })).toBeDisabled();
  expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ email: 'school@example.invalid', password: 'SchoolPassword123!' });
});

test('verification links require an explicit action and switching tokens never shows a previous pending confirmation', async () => {
  mockParams = { token: 'a'.repeat(64) };
  let release;
  global.fetch.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ message: 'Email verified. Sign in with your password.' }) });
  const { rerender } = render(<EmailVerification />);
  expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Verify email address' }));
  mockParams = { token: 'b'.repeat(64) };
  rerender(<EmailVerification />);
  await act(async () => release({ ok: true, json: async () => ({ message: 'Previous account verification' }) }));
  expect(screen.queryByText('Previous account verification')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Verify email address' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Verify email address' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Sign in with your password');
  expect(global.fetch.mock.calls[1][0]).toContain(`/verify-email/${'b'.repeat(64)}`);
  expect(screen.getByRole('button', { name: 'Verify email address' })).toBeDisabled();
});

test('expired links preserve a visible failure and a path to request another link', async () => {
  mockParams = { token: 'a'.repeat(64) };
  global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'Invalid, expired or already used email verification link' }) });
  render(<EmailVerification />);
  fireEvent.click(screen.getByRole('button', { name: 'Verify email address' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid, expired or already used');
  expect(screen.getByRole('link', { name: 'Request another verification link' })).toHaveAttribute('href', '/verify-email');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
