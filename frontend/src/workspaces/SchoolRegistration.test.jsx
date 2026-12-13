import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SchoolPortal from './SchoolPortal';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams(), jest.fn()]
}), { virtual: true });
const originalFetch = global.fetch;
beforeEach(() => {
  localStorage.removeItem('authToken');
  localStorage.removeItem('user');
  mockNavigate.mockReset();
  global.fetch = jest.fn();
});
afterEach(() => { global.fetch = originalFetch; });

test.each([true, false])('school registration awaiting verification never stores an undefined session (delivery succeeded: %s)', async delivered => {
  global.fetch.mockResolvedValueOnce({
    ok: delivered,
    json: async () => delivered ? { success: true, verificationRequired: true }
      : { success: false, accountCreated: true, verificationRequired: true, message: 'The account was saved, but verification email could not be delivered.' }
  });
  render(<SchoolPortal />);
  await screen.findByRole('heading', { name: 'School administrator' });
  for (const [placeholder, value] of [['School name', 'Verification School'], ['Admin full name', 'School Admin'], ['Admin email', 'admin@example.invalid'], ['Password', 'SchoolPassword123!']]) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Create school workspace' }));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/verify-email'));
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
});
