import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ReportCard from './ReportCard';
import { schoolRequest } from '../../shared/schoolApi';

jest.mock('../../shared/schoolApi', () => ({ schoolRequest:jest.fn() }));

const report = {
  school:{ name:'School', timeZone:'Asia/Kolkata' }, student:{ name:'Student' }, from:'2026-01-01', to:'2026-12-31',
  attendance:{ present:12, absent:1, leave:0, late:0, 'half-day':1 },
  exams:[10,40].map((maximumMarks,index) => ({
    _id:String(index), submittedAt:'2026-06-01T12:00:00Z', grade:'P', obtainedMarks:index ? 20 : 10,
    snapshot:{ title:'Test ' + index, subjectName:'Maths', maximumMarks }
  })), assessments:[]
};

test('a family report uses the chosen child, weights marks by points and blocks printing invalid dates', async () => {
  schoolRequest.mockResolvedValue(report);
  render(<ReportCard role="parent" school={report.school} initialStudentId="linked"/>);
  expect(await screen.findByText('30 / 50 · 60.0%')).toBeVisible();
  expect(schoolRequest.mock.calls[0][0]).toContain('studentId=linked');
  expect(screen.getByText('12')).toBeVisible();
  const print = screen.getByRole('button', { name:'Print / Save PDF' });
  expect(print).toBeEnabled();
  fireEvent.change(screen.getByLabelText('From'), { target:{ value:'2199-12-31' } });
  expect(print).toBeDisabled();
  expect(screen.queryByText('Student')).toBeNull();
});

test('switching students discards late results from the previous request', async () => {
  schoolRequest.mockReset();
  let resolveFirst;
  schoolRequest.mockResolvedValueOnce({ students:[{ _id:'a', name:'First' }, { _id:'b', name:'Second' }] })
    .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
    .mockResolvedValueOnce({ ...report, student:{ name:'Current student' } });
  render(<ReportCard role="admin" school={report.school}/>);
  await screen.findByRole('option',{ name:/First/ });
  const select = screen.getByRole('combobox');
  fireEvent.change(select, { target:{ value:'a' } });
  fireEvent.change(select, { target:{ value:'b' } });
  await screen.findByText('Current student');
  resolveFirst({ ...report, student:{ name:'Previous student' } });
  await Promise.resolve();
  expect(screen.queryByText('Previous student')).toBeNull();
  expect(screen.getByText('Current student')).toBeVisible();
});
