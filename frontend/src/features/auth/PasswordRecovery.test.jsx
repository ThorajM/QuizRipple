import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ForgotPassword from './ForgotPassword';
import ResetPassword from './ResetPassword';

let mockToken = 'a'.repeat(64);
jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useParams: () => ({ token: mockToken }),
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });

const originalFetch = global.fetch;
beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn();
});
afterEach(() => {
  mockToken = 'a'.repeat(64);
  window.history.replaceState({}, '', '/');
  global.fetch = originalFetch;
  jest.useRealTimers();
});

test('reset requests retain the email and conditional confirmation so resend works after the server cooldown', async () => {
  const message = 'If an active account exists, check your email and spam folder for reset instructions. Requests are limited to one per minute.';
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ success: true, message }) });
  render(<ForgotPassword />);
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'school@example.invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }));
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Resend in 60s' })).toBeDisabled();
  await act(async () => jest.advanceTimersByTime(60000));
  expect(screen.getByText(message)).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: "Didn't receive the email? Resend" })));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({ email: 'school@example.invalid' });
});

test('reset passwords reject the UTF-8 byte limit before sending and permit a corrected password', async () => {
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ message: 'Password reset successful.' }) });
  render(<ResetPassword />);
  const password = screen.getByLabelText('New Password');
  const confirmation = screen.getByLabelText('Confirm New Password');
  fireEvent.change(password, { target: { value: '\u00e9'.repeat(37) } });
  fireEvent.change(confirmation, { target: { value: '\u00e9'.repeat(37) } });
  await act(async () => jest.advanceTimersByTime(100));
  expect(screen.getByText('Password is too long (maximum 72 UTF-8 bytes)')).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.change(password, { target: { value: 'NewSchoolPassword123!' } });
  fireEvent.change(confirmation, { target: { value: 'NewSchoolPassword123!' } });
  await act(async () => jest.advanceTimersByTime(100));
  fireEvent.click(screen.getByRole('button', { name: 'Reset Password', exact: true }));
  expect(await screen.findByText('Password reset successful.')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('private setup links submit the token in the body and direct new members to verification', async () => {
  mockToken = undefined;
  const token = 'd'.repeat(64);
  window.history.replaceState({}, '', '/reset-password#' + token);
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ verificationRequired: true, message: 'Verify your email' }) });
  render(<ResetPassword />);
  const newPassword = 'NewSchoolPassword123!';
  fireEvent.change(screen.getByLabelText('New Password'), { target: { value: newPassword } });
  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: newPassword } });
  fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));
  expect(await screen.findByText('Verify your email')).toBeInTheDocument();
  const [url, options] = global.fetch.mock.calls[0];
  expect(url.endsWith('/api/auth/reset-password')).toBe(true);
  expect(JSON.parse(options.body)).toEqual({ token, newPassword });
  expect(screen.getByRole('button', { name: 'Reset Password' })).toBeDisabled();
});
