import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import Profile from './Profile';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }), { virtual: true });
const originalFetch = global.fetch;
const originalTimeout = AbortSignal.timeout;
beforeEach(() => {
  jest.useFakeTimers();
  AbortSignal.timeout = () => new AbortController().signal;
  jest.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.setItem('authToken', 'profile-session');
  localStorage.setItem('user', JSON.stringify({ id: 'member', name: 'School Member', email: 'member@example.invalid' }));
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
});
afterEach(() => {
  localStorage.clear();
  global.fetch = originalFetch;
  AbortSignal.timeout = originalTimeout;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('profile statistics load once rather than restarting on loading-state changes, and manual refresh still works', async () => {
  render(<Profile />);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByTitle('Refresh Quiz Statistics'));
  await act(async () => {});
  expect(global.fetch).toHaveBeenCalledTimes(2);
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(global.fetch).toHaveBeenCalledTimes(2);
});
