import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SchoolSignOut, { beginSignOut } from './SchoolSignOut';

const originalFetch = global.fetch;
beforeEach(() => {
  localStorage.setItem('authToken', 'previous-session');
  localStorage.setItem('user', '{"role":"teacher"}');
  global.fetch = jest.fn();
});
afterEach(() => { localStorage.clear(); global.fetch = originalFetch; });

test('sign-out removes browser access before a pending server revocation, so immediate navigation cannot reuse it', async () => {
  let resolve;
  global.fetch.mockReturnValue(new Promise(done => { resolve = done; }));
  const token = beginSignOut();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
  const complete = jest.fn();
  render(<SchoolSignOut token={token} onComplete={complete} />);
  expect(screen.getByRole('status')).toHaveTextContent('saved sign-in has been removed');
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/logout'), expect.objectContaining({ keepalive: true, headers: { Authorization: 'Bearer previous-session' } }));
  expect(complete).not.toHaveBeenCalled();
  await act(async () => resolve({ ok: true, json: async () => ({ success: true }) }));
  expect(complete).toHaveBeenCalledTimes(1);
});

test('a failed server revocation remains explicit and retryable without restoring browser credentials', async () => {
  global.fetch.mockRejectedValueOnce(new TypeError('Network unavailable')).mockResolvedValueOnce({ status: 401 });
  const complete = jest.fn();
  render(<SchoolSignOut token={beginSignOut()} onComplete={complete} />);
  await screen.findByRole('alert');
  expect(screen.getByRole('alert')).toHaveTextContent('could not be confirmed');
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(complete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry server sign-out' }));
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
});

test('a late sign-out response cannot erase or redirect a newer sign-in', async () => {
  let resolve;
  global.fetch.mockReturnValue(new Promise(done => { resolve = done; }));
  const complete = jest.fn();
  render(<SchoolSignOut token={beginSignOut()} onComplete={complete} />);
  localStorage.setItem('authToken', 'new-session');
  await act(async () => resolve({ ok: true, json: async () => ({ success: true }) }));
  expect(localStorage.getItem('authToken')).toBe('new-session');
  expect(complete).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('newer session');
});

test('unresponsive revocation leaves a retryable warning after fifteen seconds instead of an endless spinner', async () => {
  jest.useFakeTimers();
  try {
    global.fetch.mockImplementation((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const complete = jest.fn();
    render(<SchoolSignOut token={beginSignOut()} onComplete={complete} />);
    await act(async () => { jest.advanceTimersByTime(15000); });
    expect(screen.getByRole('alert')).toHaveTextContent('could not be confirmed');
    expect(screen.getByRole('button', { name: 'Retry server sign-out' })).toBeVisible();
    expect(complete).not.toHaveBeenCalled();
    expect(localStorage.getItem('authToken')).toBeNull();
  } finally { jest.useRealTimers(); }
});
