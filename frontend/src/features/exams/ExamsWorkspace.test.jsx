import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ExamsWorkspace from './ExamsWorkspace';
import ExamEditor from './ExamEditor';
import { schoolRequest } from '../../shared/schoolApi';

jest.mock('../../shared/schoolApi', () => ({ schoolRequest: jest.fn() }));
beforeEach(() => schoolRequest.mockReset());
afterEach(() => jest.restoreAllMocks());
const empty = { success: true, records: [], summary: [], total: 0, page: 1, totalPages: 1 };
const result = {
  _id: 'result-one', snapshot: { title: 'Private child result', studentName: 'First child', className: 'Eight', sectionName: 'A', subjectName: 'Science', maximumMarks: 10 },
  obtainedMarks: 8, percentage: 80, passed: true, grade: 'B', resultPublishedAt: new Date().toISOString(), scoreDetails: []
};

test('switching from examination papers to results never renders paper records as result snapshots', async () => {
  let resolveResults;
  schoolRequest.mockResolvedValueOnce({ ...empty, total: 1, records: [{
    _id: 'paper', title: 'Available paper', classId: { name: 'Eight' }, subjectId: { name: 'Science' },
    maximumMarks: 10, passingMarks: 5, durationMinutes: 10, status: 'published',
    startAt: new Date().toISOString(), endAt: new Date(Date.now() + 3600000).toISOString()
  }] }).mockImplementationOnce(() => new Promise(resolve => { resolveResults = resolve; }));
  render(<ExamsWorkspace role="student" />);
  await screen.findByRole('heading', { name: 'Available paper' });
  fireEvent.click(screen.getByRole('button', { name: 'Published examination results' }));
  expect(screen.queryByRole('heading', { name: 'Available paper' })).not.toBeInTheDocument();
  await act(async () => resolveResults(empty));
  expect(await screen.findByText('No examination results have been published for this student.')).toBeInTheDocument();
});

test('teachers open the register before editing and are asked before discarding a new draft', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  schoolRequest.mockImplementation(path => Promise.resolve(path === '/api/academics'
    ? { classes: [{ _id: 'grade', name: 'Eight' }], years: [], sections: [], subjects: [], timeZone: 'UTC' }
    : empty));
  render(<ExamsWorkspace role="teacher" />);
  await screen.findByRole('heading', { name: 'No examination papers yet' });
  expect(screen.queryByRole('textbox', { name: 'Examination title' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'New examination draft' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Examination title' }), { target: { value: 'New paper' } });
  fireEvent.click(screen.getByRole('button', { name: 'Back to exam register' }));
  expect(screen.getByRole('textbox', { name: 'Examination title' })).toHaveValue('New paper');
  fireEvent.click(screen.getByRole('button', { name: 'Back to exam register' }));
  expect(screen.getByRole('heading', { name: 'Exam register' })).toHaveFocus();
  expect(confirm).toHaveBeenCalledTimes(2);
});

test('students can read scheduled exam details before the start button becomes available', async () => {
  const now = Date.now();
  schoolRequest.mockResolvedValue({
    ...empty, serverTime: new Date(now).toISOString(), total: 1, records: [{
      _id: 'upcoming', title: 'Upcoming paper', status: 'published', startAt: new Date(now + 3600000).toISOString(),
      endAt: new Date(now + 7200000).toISOString(), durationMinutes: 30, maximumMarks: 20, passingMarks: 10
    }]
  });
  render(<ExamsWorkspace role="student" />);
  fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
  expect(screen.getByRole('button', { name: 'Start examination now' })).toBeDisabled();
  expect(screen.getByText(/You can start on/)).toBeInTheDocument();
  expect(schoolRequest).toHaveBeenCalledTimes(1);
});

test('changing the selected child hides the previous child results while the next response loads', async () => {
  let resolveResults;
  schoolRequest.mockResolvedValueOnce({ ...empty, total: 1, records: [result] })
    .mockImplementationOnce(() => new Promise(resolve => { resolveResults = resolve; }));
  render(<ExamsWorkspace role="parent" initialStudentId="first" students={[{ _id: 'first', name: 'First child' }, { _id: 'second', name: 'Second child' }]} />);
  await screen.findByText('Private child result');
  fireEvent.change(screen.getByRole('combobox', { name: 'Verified child' }), { target: { value: 'second' } });
  expect(screen.queryByText('Private child result')).not.toBeInTheDocument();
  await act(async () => resolveResults(empty));
  expect(await screen.findByText('No examination results have been published for this student.')).toBeInTheDocument();
});

test('malformed or oversized question structures cannot replace the editable builder', () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<ExamEditor setup={{ classes: [], years: [], sections: [], subjects: [], timeZone: 'UTC' }} onSave={jest.fn()} />);
  const invalid = [
    { type: 'short-answer', text: 'Unsafe preview', marks: 1, options: {} },
    { type: 'mcq', text: 'Non-text option', marks: 1, options: [{ text: 'Wrong shape' }, 'Text'], correctAnswers: [0] },
    { type: 'mcq', text: 'Too many controls', marks: 1, options: Array.from({ length: 11 }, (_, index) => String(index)), correctAnswers: [0] }
  ];
  invalid.forEach(question => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Question JSON' }), { target: { value: JSON.stringify([question]) } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace builder with JSON' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Question 1:');
    expect(screen.getByRole('textbox', { name: 'Question text' })).toHaveValue('');
  });
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview paper and keys' }));
  expect(screen.getByRole('button', { name: 'Return to question builder' })).toBeInTheDocument();
});

test('all eight supported JSON question formats can be reviewed without saving or publishing', () => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  const save = jest.fn();
  const questions = [
    { type: 'mcq', text: 'One choice', marks: 2, options: ['First', 'Second'], correctAnswers: [0] },
    { type: 'multiple-select', text: 'Two choices', marks: 2, options: ['First', 'Second'], correctAnswers: [0, 1] },
    { type: 'true-false', text: 'A fact', marks: 1, correctAnswer: true },
    { type: 'fill-blank', text: 'Complete this', marks: 1, correctAnswers: ['Answer'] },
    { type: 'short-answer', text: 'Explain briefly', marks: 3 },
    { type: 'long-answer', text: 'Explain fully', marks: 5, explanation: 'Private rubric' },
    { type: 'numerical', text: 'A number', marks: 2, correctAnswer: 1, tolerance: 0.1 },
    { type: 'matching', text: 'Match these', marks: 2, pairs: [{ left: 'India', right: 'New Delhi' }, { left: 'Denmark', right: 'Copenhagen' }] }
  ];
  render(<ExamEditor setup={{ classes: [], years: [], sections: [], subjects: [], timeZone: 'UTC' }} onSave={save} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Question JSON' }), { target: { value: JSON.stringify(questions) } });
  fireEvent.click(screen.getByRole('button', { name: 'Replace builder with JSON' }));
  expect(screen.getAllByRole('group', { name: /^Question \d+$/ })).toHaveLength(8);
  fireEvent.click(screen.getByRole('button', { name: 'Preview paper and keys' }));
  expect(screen.getByRole('heading', { name: '8. Match these (2 marks)' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test('a validated CSV upload waits for teacher approval and an invalid replacement leaves the builder intact', async () => {
  render(<ExamEditor setup={{ classes: [], years: [], sections: [], subjects: [], timeZone: 'UTC' }} onSave={jest.fn()} />);
  const question = screen.getByRole('textbox', { name: 'Question text' });
  fireEvent.change(question, { target: { value: 'Original draft question' } });
  const upload = screen.getByLabelText('Upload CSV or JSON');
  const csv = 'type,question,marks,correct,option1,option2\nmcq,Imported question,2,1,Yes,No';
  fireEvent.change(upload, { target: { files: [new File([csv], 'paper.csv', { type: 'text/csv' })] } });
  await screen.findByText('CSV detected · 1 question');
  expect(question).toHaveValue('Original draft question');
  fireEvent.click(screen.getByRole('button', { name: 'Use imported questions' }));
  expect(question).toHaveValue('Imported question');
  const malformed = csv.replace(',2,1,', ',2,8,');
  fireEvent.change(upload, { target: { files: [new File([malformed], 'paper.csv', { type: 'text/csv' })] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('CSV row 2');
  expect(question).toHaveValue('Imported question');
  expect(screen.queryByRole('button', { name: 'Use imported questions' })).not.toBeInTheDocument();
});
