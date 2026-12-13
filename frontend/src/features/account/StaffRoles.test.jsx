import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import StaffRoles from './StaffRoles';
import { schoolRequest } from '../../shared/schoolApi';

jest.mock('../../shared/schoolApi', () => ({ schoolRequest: jest.fn() }));

const people = [
  { _id:'t1', name:'Alex', role:'teacher', email:'alex@example.invalid' },
  { _id:'t2', name:'Blair', role:'teacher', email:'blair@example.invalid', isActive:false },
  { _id:'s1', name:'Chris', role:'student' }
];
const catalog = {
  presets: { Teacher:[], Principal:['attendance','results'], 'Custom role':[] },
  permissions: { attendance:['Attendance','Manage registers'], results:['Results','View all scores'] }
};

beforeEach(() => { schoolRequest.mockReset().mockResolvedValue({ history:[] }); });

test('administrators can tailor a preset and only the selected teacher receives that revision', async () => {
  const saved = jest.fn();
  render(<StaffRoles people={people} catalog={catalog} onSaved={saved}/>);
  await screen.findByText('No changes recorded.');
  expect(screen.queryByText('Chris')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Staff role'), { target:{ value:'Principal' } });
  const check = screen.getByRole('checkbox',{ name:/Attendance/ });
  expect(check).toBeChecked();
  fireEvent.click(check);
  const grant = { title:'Principal', permissions:['results'], revision:1 };
  schoolRequest.mockResolvedValueOnce({ staffAccess:grant, entry:{ at:new Date(), before:{ title:'Teacher' }, after:grant } });
  fireEvent.click(screen.getByText('Save access'));
  await screen.findByText(/Saved Alex as Principal/);
  expect(schoolRequest).toHaveBeenCalledWith('/api/school/people/t1/access', { method:'PUT', body:{ ...grant, revision:0 } });
  expect(saved).toHaveBeenCalledWith('t1',grant);
});

test('search hides a non-matching editor and an inactive teacher cannot receive a new grant', async () => {
  render(<StaffRoles people={people} catalog={catalog}/>);
  await screen.findByText('No changes recorded.');
  fireEvent.change(screen.getByLabelText('Search teachers'), { target:{ value:'blair' } });
  expect(screen.queryByLabelText('Staff role')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{ name:/Blair/ }));
  await screen.findByText('No changes recorded.');
  expect(screen.getByRole('option',{ name:'Principal' })).toBeDisabled();
  expect(screen.getByText('Save access')).toBeDisabled();
});

test('revocation sends an empty permission list and a rejected save does not change the role', async () => {
  const saved = jest.fn();
  const staffAccess = { title:'Principal', permissions:['attendance'], revision:3 };
  schoolRequest.mockResolvedValueOnce({ staffAccess, history:[] }).mockRejectedValueOnce(new Error('Access changed. Refresh.'));
  render(<StaffRoles people={[{ ...people[0], staffAccess }]} catalog={catalog} onSaved={saved}/>);
  await screen.findByText('No changes recorded.');
  fireEvent.click(screen.getByText('Reset to Teacher'));
  fireEvent.click(screen.getByText('Remove extra access'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Access changed');
  expect(schoolRequest).toHaveBeenLastCalledWith('/api/school/people/t1/access', {
    method:'PUT', body:{ title:'Teacher', permissions:[], revision:3 }
  });
  expect(saved).not.toHaveBeenCalled();
});
