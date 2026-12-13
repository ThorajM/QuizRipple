import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CertificatePage from './CertificatePage';

let mockParams = {};
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  Link: ({ to, children }) => <a href={to}>{children}</a>,
  useNavigate: () => mockNavigate,
  useParams: () => mockParams,
  useSearchParams: () => [new URLSearchParams()]
}), { virtual: true });

test('returning from a pending verification enables a new check and ignores the stale response', async () => {
  const originalFetch = global.fetch;
  let release;
  global.fetch = jest.fn().mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ valid: false, certificate: {
      status: 'revoked', studentName: 'Current recipient', schoolName: 'School', title: 'Certificate',
      certificateNumber: 'SCH-002', issueDate: '2026-11-30T00:00:00.000Z'
    } }) });
  try {
    mockParams = { code: 'A'.repeat(32) };
    const { rerender } = render(<CertificatePage verify />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check certificate' })).toBeDisabled());
    mockParams = {};
    rerender(<CertificatePage verify />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check certificate' })).toBeEnabled());
    fireEvent.change(screen.getByRole('textbox', { name: 'Certificate verification code' }), { target: { value: 'B'.repeat(32) } });
    fireEvent.click(screen.getByRole('button', { name: 'Check certificate' }));
    expect(mockNavigate).toHaveBeenCalledWith(`/certificates/verify/${'B'.repeat(32)}`);
    mockParams = { code: 'B'.repeat(32) };
    rerender(<CertificatePage verify />);
    expect(await screen.findByText('Current recipient')).toBeVisible();
    await act(async () => release({ ok: true, json: async () => ({ valid: true, certificate: {
      status: 'issued', studentName: 'Stale recipient', schoolName: 'School', title: 'Certificate',
      certificateNumber: 'SCH-001', issueDate: '2026-11-30T00:00:00.000Z'
    } }) }));
    expect(screen.queryByText('Stale recipient')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Certificate is not currently valid' })).toBeVisible();
  } finally { global.fetch = originalFetch; }
});

test('accepts a pasted verification URL and sends only the normalized code to the local registry', () => {
  mockParams = {};
  mockNavigate.mockClear();
  render(<CertificatePage verify/>);
  const field = screen.getByLabelText('Certificate verification code');
  const submit = screen.getByRole('button', { name: 'Check certificate' });
  fireEvent.change(field, { target: { value: 'not-a-code' } });
  fireEvent.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('32-character');
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: ' https://demo.example/certificates/verify/' + 'a1'.repeat(16) + '?source=print ' } });
  fireEvent.click(submit);
  expect(mockNavigate).toHaveBeenCalledWith('/certificates/verify/' + 'A1'.repeat(16));
});

test('distinguishes missing records and unavailable schools from issued records on retry', async () => {
  const originalFetch = global.fetch;
  mockParams = { code: 'D'.repeat(32) };
  const result = status => ({ ok: true, json: async () => ({
    valid: status === 'issued',
    certificate: { status, issueDate: '2026-10-01', studentName: 'Test recipient', schoolName: 'Example', title: 'Award', certificateNumber: '001' }
  }) });
  global.fetch = jest.fn().mockResolvedValueOnce({ status:404 })
    .mockResolvedValueOnce(result('school-unavailable')).mockResolvedValueOnce(result('issued'));
  try {
    render(<CertificatePage verify/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('No certificate found');
    const submit = screen.getByRole('button', { name: 'Check certificate' });
    fireEvent.click(submit);
    expect(await screen.findByText('School unavailable')).toBeVisible();
    expect(screen.queryByText('Revoked')).toBeNull();
    fireEvent.click(submit);
    expect(await screen.findByText('Issued record found')).toBeVisible();
    expect(screen.queryByText('School unavailable')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name:'Clear' }));
    expect(screen.getByLabelText('Certificate verification code')).toHaveValue('');
    expect(screen.queryByText('Test recipient')).toBeNull();
  } finally { global.fetch = originalFetch; mockParams = {}; }
});
