import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import AssessmentAttempt from './AssessmentAttempt';
import { schoolRequest } from '../../shared/schoolApi';

jest.mock('../../shared/schoolApi', () => ({ schoolRequest: jest.fn() }));

test('a failed answer save blocks submission until retry confirms persistence', async () => {
  const now = new Date();
  const draftAnswers = [{ questionId: 'q1', optionId: 'b' }];
  const submitted = jest.fn().mockResolvedValue();
  schoolRequest.mockResolvedValueOnce({
    quiz: { questions: [{ id: 'q1', text: 'Choose a number', points: 1, options: [{ id: 'a', text: 'One' }, { id: 'b', text: 'Two' }] }] },
    phase: 'in-progress', draftAnswers: [], draftRevision: 0, draftSavedAt: null, serverTime: now.toISOString(),
    expiresAt: new Date(now.getTime() + 60000).toISOString()
  }).mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockResolvedValueOnce({ draftAnswers, draftRevision: 1, draftSavedAt: now.toISOString() })
    .mockResolvedValueOnce({ success: true });
  render(<AssessmentAttempt assignment={{ _id: 'assignment', title: 'Saved answer test', started: false }} onClose={jest.fn()} onSubmitted={submitted} />);
  fireEvent.click(await screen.findByRole('radio', { name: 'Two' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
  expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Submit test' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry saving answers' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit test' })).toBeEnabled());
  expect(schoolRequest).toHaveBeenNthCalledWith(3, '/api/school/assignments/assignment/answers', {
    method: 'PATCH', body: { answers: draftAnswers, revision: 0 }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit test' }));
  await waitFor(() => expect(submitted).toHaveBeenCalledTimes(1));
  expect(schoolRequest).toHaveBeenLastCalledWith('/api/school/assignments/assignment/submit', { method: 'POST', body: { answers: draftAnswers } });
});
