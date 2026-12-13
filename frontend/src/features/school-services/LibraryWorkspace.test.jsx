import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { schoolRequest } from '../../shared/schoolApi';
import LibraryWorkspace from './LibraryWorkspace';

jest.mock('../../shared/schoolApi', () => ({ ...jest.requireActual('../../shared/schoolApi'), schoolRequest: jest.fn() }));

test('switches catalogue and history without interpreting one response as the other', async () => {
  schoolRequest.mockImplementation(path => Promise.resolve({
    page: 1, totalPages: 1, total: 1, schoolToday: '2026-11-30',
    records: path.startsWith('/api/library/books') ? [{
      _id: 'book', title: 'Catalogue title', author: 'Author', isbn: '', category: '',
      publisher: '', quantity: 1, availableCopies: 1, status: 'active'
    }] : [{
      _id: 'loan', bookId: { _id: 'book', title: 'Borrowed title' },
      userId: { name: 'Student', email: 'student@example.invalid' },
      issuedAt: '2026-11-30T09:00:00.000Z', dueAt: '2026-12-01T00:00:00.000Z',
      status: 'issued', overdueDays: 0, estimatedFineMinor: 0, currency: 'INR'
    }]
  }));
  render(<LibraryWorkspace role="student" />);
  expect(await screen.findByRole('cell', { name: 'Catalogue title' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Borrowing history' }));
  expect(await screen.findByRole('cell', { name: 'Borrowed title' })).toBeVisible();
  expect(screen.queryByRole('cell', { name: 'Catalogue title' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Book catalogue' }));
  expect(await screen.findByRole('cell', { name: 'Catalogue title' })).toBeVisible();
  expect(screen.queryByRole('cell', { name: 'Borrowed title' })).not.toBeInTheDocument();
});
