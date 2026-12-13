import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import NoticesWorkspace from './NoticesWorkspace';
import { schoolRequest } from '../../shared/schoolApi';

jest.mock('../../shared/schoolApi', () => ({ schoolRequest: jest.fn() }));
beforeEach(() => schoolRequest.mockReset());
const notice = { _id: 'notice-one', title: 'Parent information', message: '<b>Literal message</b>', audience: 'parents', createdAt: new Date().toISOString(), readAt: null };
const inbox = { records: [notice], total: 1, unread: 1, page: 1, totalPages: 1 };

test('a failed read confirmation stays unread and an explicit retry loads the persisted personal state', async () => {
  schoolRequest.mockResolvedValueOnce(inbox).mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValueOnce({ ...inbox, unread: 0, records: [{ ...notice, readAt: new Date().toISOString() }] });
  render(<NoticesWorkspace role="parent" />);
  await screen.findByText('<b>Literal message</b>');
  fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
  expect(screen.getByText('Unread')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
  await screen.findByText('Notice marked as read for your account.');
  expect(screen.queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument();
  expect(screen.getByText('1 notices; 0 unread across this entire view.')).toBeInTheDocument();
  expect(schoolRequest.mock.calls.filter(([path]) => path === '/api/communications/notice-one/read')).toHaveLength(2);
});

test('notice history switching hides the previous response until the requested view loads', async () => {
  let resolveHistory;
  schoolRequest.mockResolvedValueOnce(inbox).mockImplementationOnce(() => new Promise(resolve => { resolveHistory = resolve; }));
  render(<NoticesWorkspace role="parent" />);
  await screen.findByText('Parent information');
  fireEvent.click(screen.getByRole('button', { name: 'Notice history' }));
  expect(screen.queryByText('Parent information')).not.toBeInTheDocument();
  await act(async () => resolveHistory({ ...inbox, records: [{ ...notice, title: 'Archived information', archivedAt: new Date().toISOString() }] }));
  expect(await screen.findByText('Archived information')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Archive notice' })).not.toBeInTheDocument();
});
