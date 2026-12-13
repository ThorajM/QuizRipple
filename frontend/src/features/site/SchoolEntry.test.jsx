import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import SignIn from '../auth/SignIn';
import SchoolSphereLanding from './SchoolSphereLanding';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => mockNavigate
}), { virtual: true });
const originalFetch = global.fetch;
beforeEach(() => { localStorage.clear(); mockNavigate.mockReset(); global.fetch = jest.fn(); });
afterEach(() => { global.fetch = originalFetch; localStorage.clear(); });
const submit = () => {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'Teacher@School.edu' } });
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'Teacher123!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

test('landing has one sign-in entry and returns signed-in users to their school', () => {
  const { unmount } = render(<SchoolSphereLanding />);
  expect(screen.getAllByRole('link', { name: 'Sign in' })).toHaveLength(1);
  expect(screen.getAllByRole('link', { name: 'Create or join a school' })).toHaveLength(1);
  unmount();
  localStorage.setItem('authToken', 'saved-session');
  render(<SchoolSphereLanding />);
  expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open workspace' })).toHaveAttribute('href', '/signin');
});

test.each([['teacher', '/school'], ['parent', '/parent'], ['superadmin', '/platform']])('one sign-in routes the %s to the correct workspace', async (role, destination) => {
  global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'valid-session', user: { id: 'user-id', role } }) });
  render(<SignIn />);
  submit();
  await screen.findByRole('button', { name: 'Sign in' });
  expect(mockNavigate).toHaveBeenCalledWith(destination, { replace: true });
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).email).toBe('teacher@school.edu');
  expect(localStorage.getItem('authToken')).toBe('valid-session');
});

test('incomplete login responses never create a broken session or navigate', async () => {
  global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'missing-user' }) });
  render(<SignIn />);
  submit();
  expect(await screen.findByRole('alert')).toHaveTextContent('complete session');
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test.each([[401, 'local demo'], [404, 'local demo'], [503, 'temporarily unavailable'], [200, 'API address']])(
  'sign-in explains a failed service response (%s) without storing a session', async (status, message) => {
    global.fetch.mockResolvedValueOnce({ ok: status === 200, status, json: async () => {
      if (status === 200) throw new SyntaxError('HTML');
      return {};
    } });
    render(<SignIn />);
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(localStorage.getItem('authToken')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
