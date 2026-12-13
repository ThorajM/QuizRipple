import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import SchoolPortal from './SchoolPortal';
import ParentPortal from './ParentPortal';
import PlatformPortal from './PlatformPortal';
import { schoolRequest } from '../shared/schoolApi';

let mockSearch = '';
const mockListeners = new Set();
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => {
    const React = require('react');
    const [search, setSearch] = React.useState(mockSearch);
    React.useEffect(() => {
      mockListeners.add(setSearch);
      return () => mockListeners.delete(setSearch);
    }, []);
    return [new URLSearchParams(search), change => {
      mockSearch = (typeof change === 'function' ? change(new URLSearchParams(mockSearch)) : change).toString();
      mockListeners.forEach(listener => listener(mockSearch));
    }];
  }
}), { virtual: true });
jest.mock('../shared/schoolApi', () => ({ API: '', schoolRequest: jest.fn() }));
jest.mock('../features/academics/AcademicsWorkspace', () => () => <h2>Academic configuration</h2>);
jest.mock('../features/academics/AttendanceWorkspace', () => ({ initialStudentId }) => <h2>Attendance for {initialStudentId}</h2>);
jest.mock('../features/academics/LearningWorkspace', () => () => null);
jest.mock('../features/academics/TimetableWorkspace', () => () => null);
jest.mock('../features/school-services/LibraryWorkspace', () => () => null);
jest.mock('../features/school-services/TransportWorkspace', () => () => null);
jest.mock('../features/certificates/CertificatesWorkspace', () => () => null);
jest.mock('../features/finance/FinanceWorkspace', () => ({ initialStudentId }) => <h2>Saved fees for {initialStudentId}</h2>);
jest.mock('../features/exams/ExamsWorkspace', () => () => null);
jest.mock('../features/school-services/NoticesWorkspace', () => () => <h2>Saved school notices</h2>);
jest.mock('../features/account/SchoolAccount', () => () => <h2>Change your password</h2>);
jest.mock('../features/assessments/AssessmentAttempt', () => ({ assignment, onClose }) => <section role="dialog" aria-label={assignment.title}><button onClick={onClose}>Close test</button></section>);

const originalFetch = global.fetch;
const children = [
  { _id: 'child-a', name: 'Alex', email: 'alex@example.invalid', className: 'Grade 7' },
  { _id: 'child-b', name: 'Blair', email: 'blair@example.invalid', className: 'Grade 8' }
];
function location(search) {
  act(() => { mockSearch = search; mockListeners.forEach(listener => listener(search)); });
}
function school(role = 'admin') {
  global.fetch = jest.fn(async url => ({
    ok: true, json: async () => {
      const path = new URL(url, window.location.origin).pathname;
      if (path === '/api/school/me') return { user: { id: 'member', name: 'School Member', role }, school: { name: 'Verified School', code: 'SCHOOL', teacherJoinCode: 'TEACHER', studentJoinCode: 'STUDENT' } };
      if (path === '/api/school/overview') return { counts: { teachers: 1, students: 1, quizzes: 1, assignments: 1 }, announcements: [] };
      if (path === '/api/academics') return { classes: [], years: [] };
      if (path.endsWith('/people')) return { users: [] };
      if (path.endsWith('/quizzes')) return { quizzes: [] };
      if (path.endsWith('/assignments')) return { assignments: [{ _id: 'test-a', title: 'Saved science test', started: true, submitted: false, dueAt: '2099-01-01', quizId: { title: 'Science', status: 'published' } }] };
      return { submissions: [] };
    }
  }));
}
beforeEach(() => {
  mockSearch = '';
  mockNavigate.mockClear();
  schoolRequest.mockReset();
  localStorage.setItem('authToken', 'saved-session');
});
afterEach(() => { global.fetch = originalFetch; localStorage.clear(); });

test('school navigation survives remount and browser history, with readable headings', async () => {
  school();
  let page = render(<SchoolPortal />);
  await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
  expect(JSON.parse(localStorage.getItem('user')).role).toBe('admin');
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Academic setup' }));
  expect(new URLSearchParams(mockSearch).get('view')).toBe('academics');
  page.unmount();
  page = render(<SchoolPortal />);
  await screen.findByRole('heading', { name: 'Academic setup', level: 1 });
  location('view=announcements');
  expect(screen.getByRole('heading', { name: 'School notices', level: 1 })).toBeVisible();
  location('view=academics');
  expect(screen.getByRole('heading', { name: 'Academic configuration' })).toBeVisible();
});

test.each(['people', 'does-not-exist'])('a student URL cannot open unavailable section %s', async view => {
  school('student'); mockSearch = `view=${view}`;
  render(<SchoolPortal />);
  await screen.findByRole('heading', { name: 'Dashboard' });
  expect(screen.getByRole('alert')).toHaveTextContent('not available for your role');
  expect(screen.queryByRole('heading', { name: 'Add school member' })).not.toBeInTheDocument();
  expect(global.fetch.mock.calls.some(([url]) => url.endsWith('/people'))).toBe(false);
});

test.each([401, 503])('school session failure %s distinguishes revoked credentials from a temporary outage', async status => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status, json: async () => ({ message: status === 401 ? 'Session has been signed out' : 'Database temporarily unavailable' }) });
  render(<SchoolPortal />);
  if (status === 401) {
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/signin', { replace: true }));
    expect(localStorage.getItem('authToken')).toBeNull();
  } else {
    await screen.findByRole('heading', { name: 'School workspace unavailable' });
    expect(localStorage.getItem('authToken')).toBe('saved-session');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(mockNavigate).not.toHaveBeenCalled();
  }
});

test('a late unauthorized school response cannot remove a newer saved session', async () => {
  let resolve;
  global.fetch = jest.fn().mockReturnValue(new Promise(done => { resolve = done; }));
  render(<SchoolPortal />);
  localStorage.setItem('authToken', 'newer-session');
  await act(async () => resolve({ ok: false, status: 401, json: async () => ({ message: 'Previous session revoked' }) }));
  expect(localStorage.getItem('authToken')).toBe('newer-session');
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('the active assigned test is restored after refresh and closing removes only the attempt parameter', async () => {
  school('student'); mockSearch = 'view=assignments&attempt=test-a';
  render(<SchoolPortal />);
  await screen.findByRole('dialog', { name: 'Saved science test' });
  fireEvent.click(screen.getByRole('button', { name: 'Close test' }));
  expect(new URLSearchParams(mockSearch).get('view')).toBe('assignments');
  expect(new URLSearchParams(mockSearch).has('attempt')).toBe(false);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await screen.findByRole('heading', { name: 'Tests assigned to you' });
});

test('parent fee selection survives refresh and child changes update the URL and scope together', async () => {
  mockSearch = 'view=fees&child=child-b';
  schoolRequest.mockResolvedValue({ children });
  let page = render(<ParentPortal />);
  await screen.findByRole('heading', { name: 'Saved fees for child-b' });
  fireEvent.change(screen.getByLabelText('Viewing child'), { target: { value: 'child-a' } });
  expect(screen.getByRole('heading', { name: 'Saved fees for child-a' })).toBeVisible();
  expect(new URLSearchParams(mockSearch).get('child')).toBe('child-a');
  page.unmount(); page = render(<ParentPortal />);
  await screen.findByRole('heading', { name: 'Saved fees for child-a' });
});

test('an unlinked child ID never renders or fetches child records', async () => {
  mockSearch = 'view=progress&child=someone-else';
  schoolRequest.mockResolvedValue({ children });
  render(<ParentPortal />);
  await screen.findByRole('alert');
  expect(screen.getByRole('alert')).toHaveTextContent('not linked');
  expect(schoolRequest).toHaveBeenCalledTimes(1);
});

test('late progress for the previous child cannot replace the current child, including history navigation', async () => {
  mockSearch = 'view=progress&child=child-a';
  let resolveAlex;
  schoolRequest.mockImplementation(path => {
    if (path === '/api/modules/parent-children') return Promise.resolve({ children });
    if (path.includes('/child-a/')) return new Promise(resolve => { resolveAlex = resolve; });
    return Promise.resolve({ submissions: [{ _id: 'result-b', quizId: { title: 'Blair saved test' }, percentage: 80, passed: true, submittedAt: '2026-01-01' }] });
  });
  render(<ParentPortal />);
  await waitFor(() => expect(resolveAlex).toBeDefined());
  location('view=progress&child=child-b');
  await screen.findByText('Blair saved test');
  await act(async () => resolveAlex({ submissions: [{ _id: 'result-a', quizId: { title: 'Alex saved test' }, submittedAt: '2026-01-01' }] }));
  expect(screen.queryByText('Alex saved test')).not.toBeInTheDocument();
  expect(screen.getByText('Blair saved test')).toBeVisible();
  location('view=progress&child=child-a');
  expect(screen.queryByText('Blair saved test')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Loading saved results');
});

test('failed parent links remain visibly retryable, not an empty family', async () => {
  schoolRequest.mockRejectedValueOnce(new Error('Service temporarily unavailable')).mockResolvedValue({ children });
  render(<ParentPortal />);
  await screen.findByRole('alert');
  expect(screen.queryByText(/No verified children/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry linked children' }));
  await screen.findByRole('heading', { name: 'Alex' });
});

test('platform search is submitted deliberately, survives remount and ignores stale directory responses', async () => {
  let resolveFirst;
  schoolRequest.mockImplementation(path => {
    if (path.endsWith('/overview')) return Promise.resolve({ overview: { schools: 2, activeSchools: 2, inactiveSchools: 0, students: 10 } });
    if (path.endsWith('search=')) return new Promise(resolve => { resolveFirst = resolve; });
    return Promise.resolve({ schools: [{ _id: 'school-b', name: 'Birch School', code: 'BIRCH', status: 'active' }] });
  });
  let page = render(<PlatformPortal />);
  await waitFor(() => expect(resolveFirst).toBeDefined());
  fireEvent.change(screen.getByLabelText('Search schools'), { target: { value: 'Birch' } });
  expect(schoolRequest).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }));
  await screen.findByText('Birch School');
  await act(async () => resolveFirst({ schools: [{ _id: 'old', name: 'Old response', status: 'active' }] }));
  expect(screen.queryByText('Old response')).not.toBeInTheDocument();
  page.unmount(); page = render(<PlatformPortal />);
  await screen.findByText('Birch School');
  expect(screen.getByLabelText('Search schools')).toHaveValue('Birch');
});

test('platform outages show an explicit recovery action rather than an empty directory', async () => {
  schoolRequest.mockRejectedValue(new Error('Platform unavailable'));
  render(<PlatformPortal />);
  await screen.findByRole('alert');
  expect(screen.getByRole('button', { name: 'Retry platform data' })).toBeEnabled();
  expect(screen.queryByText('No schools have registered yet.')).not.toBeInTheDocument();
});
