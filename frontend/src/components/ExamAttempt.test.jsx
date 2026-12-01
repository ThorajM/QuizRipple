import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ExamAttempt from './ExamAttempt';
import { schoolRequest } from '../schoolApi';

jest.mock('../schoolApi', () => ({ schoolRequest: jest.fn() }));
const question = { id: 'written', type: 'short-answer', text: 'Explain your reasoning', marks: 5 };
const initial = (questions = [question]) => {
  const now = new Date();
  return {
    paper: { _id: 'paper', title: 'School examination', questions, maximumMarks: 5 },
    attempt: { _id: 'sitting', revision: 0, status: 'in-progress', answers: [], reviewQuestionIds: [],
      startedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 60000).toISOString(), savedAt: null, resultPublishedAt: null },
    canSave: true, serverTime: now.toISOString()
  };
};
beforeEach(() => {
  schoolRequest.mockReset();
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

test('queued typing survives a failed save, retries its exact revision, and reconciles an unconfirmed submission', async () => {
  const start = initial();
  let rejectSave;
  const firstAnswer = [{ questionId: question.id, text: 'First response' }];
  const secondAnswer = [{ questionId: question.id, text: 'Second response while saving' }];
  const firstSaved = { attempt: { ...start.attempt, answers: firstAnswer, revision: 1, savedAt: start.serverTime }, serverTime: start.serverTime };
  const secondSaved = { attempt: { ...start.attempt, answers: secondAnswer, revision: 2, savedAt: start.serverTime }, serverTime: start.serverTime };
  schoolRequest.mockResolvedValueOnce(start)
    .mockImplementationOnce(() => new Promise((resolve, reject) => { rejectSave = reject; }))
    .mockResolvedValueOnce(firstSaved)
    .mockResolvedValueOnce(secondSaved)
    .mockRejectedValueOnce(new Error('Submission response lost'))
    .mockResolvedValueOnce({ ...start, canSave: false, attempt: { ...secondSaved.attempt, revision: 3, status: 'submitted', submitReason: 'manual' } });
  render(<ExamAttempt paper={{ _id: 'paper', title: 'School examination' }} onClose={jest.fn()} />);
  const field = await screen.findByRole('textbox', { name: 'Written response' });
  fireEvent.change(field, { target: { value: 'First response' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save answers now' }));
  expect(field).toBeEnabled();
  fireEvent.change(field, { target: { value: 'Second response while saving' } });
  await act(async () => rejectSave(new Error('Answer save response lost')));
  expect(field).toHaveValue('Second response while saving');
  expect(field).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Submit confirmed answers' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry the same answer save' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit confirmed answers' })).toBeEnabled());
  const expected = { method: 'PATCH', body: { revision: 0, answers: firstAnswer, reviewQuestionIds: [] } };
  expect(schoolRequest).toHaveBeenNthCalledWith(2, '/api/exams/papers/paper/answers', expected);
  expect(schoolRequest).toHaveBeenNthCalledWith(3, '/api/exams/papers/paper/answers', expected);
  expect(schoolRequest).toHaveBeenNthCalledWith(4, '/api/exams/papers/paper/answers', {
    method: 'PATCH', body: { revision: 1, answers: secondAnswer, reviewQuestionIds: [] }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit confirmed answers' }));
  await screen.findByText(/Submission could not be confirmed/);
  expect(field).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Submit confirmed answers' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Reload server-confirmed answers' }));
  await screen.findByText(/Your submission is saved/);
  expect(field).toHaveValue('Second response while saving');
  expect(schoolRequest).toHaveBeenNthCalledWith(5, '/api/exams/papers/paper/submit', { method: 'POST', body: { revision: 2 } });
  expect(schoolRequest).toHaveBeenNthCalledWith(6, '/api/exams/papers/paper/attempt', {});
});

test('expiry reads the automatically finalized saved attempt without sending late local answers', async () => {
  const option = { id: 'yes', text: 'Yes' };
  const start = initial([{ id: 'choice', type: 'mcq', text: 'Select yes', marks: 1, options: [option, { id: 'no', text: 'No' }] }]);
  start.attempt.expiresAt = new Date(Date.now() - 1000).toISOString();
  start.attempt.answers = [{ questionId: 'choice', optionIds: ['yes'] }];
  schoolRequest.mockResolvedValueOnce(start).mockResolvedValueOnce({
    ...start, canSave: false, attempt: { ...start.attempt, status: 'evaluated', revision: 1, submitReason: 'time-expired' }
  });
  render(<ExamAttempt paper={{ _id: 'paper', title: 'School examination' }} onClose={jest.fn()} />);
  await screen.findByText(/Submitted \(time-expired\)/);
  expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Yes' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Submit confirmed answers' })).toBeDisabled();
  expect(schoolRequest).toHaveBeenCalledTimes(2);
  expect(schoolRequest).toHaveBeenLastCalledWith('/api/exams/papers/paper/attempt');
  expect(screen.queryByText(/Published result:/)).not.toBeInTheDocument();
});

test('incomplete numerical typing remains editable and is never silently saved as zero', async () => {
  const start = initial([{ id: 'number', type: 'numerical', text: 'Enter the numerical answer', marks: 1 }]);
  schoolRequest.mockResolvedValueOnce(start).mockResolvedValueOnce({
    attempt: { ...start.attempt, revision: 1, savedAt: start.serverTime, answers: [{ questionId: 'number', number: 1.1 }] }, serverTime: start.serverTime
  });
  render(<ExamAttempt paper={{ _id: 'paper', title: 'School examination' }} onClose={jest.fn()} />);
  const field = await screen.findByRole('textbox', { name: 'Numerical response' });
  fireEvent.change(field, { target: { value: '-' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save answers now' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Complete the numerical response');
  expect(field).toBeEnabled();
  expect(schoolRequest).toHaveBeenCalledTimes(1);
  fireEvent.change(field, { target: { value: '1.1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save answers now' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit confirmed answers' })).toBeEnabled());
  expect(schoolRequest).toHaveBeenLastCalledWith('/api/exams/papers/paper/answers', {
    method: 'PATCH', body: { revision: 0, answers: [{ questionId: 'number', number: 1.1 }], reviewQuestionIds: [] }
  });
});
