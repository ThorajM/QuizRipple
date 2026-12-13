import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { schoolRequest } from '../../shared/schoolApi';
import TransportWorkspace from './TransportWorkspace';

jest.mock('../../shared/schoolApi', () => ({ ...jest.requireActual('../../shared/schoolApi'), schoolRequest: jest.fn() }));

test('refresh clears a stale editor so the next vehicle edit uses the current revision', async () => {
  let vehicle = {
    _id: 'vehicle', __v: 0, registration: 'TS01', capacity: 1, availableSeats: 1,
    driverName: 'First driver', driverPhone: '9876543210', routeName: 'North route',
    currency: 'INR', status: 'active', stops: []
  };
  const revisions = [];
  schoolRequest.mockImplementation((path, options) => {
    if (options?.method === 'PATCH') {
      revisions.push(options.body.revision);
      if (options.body.revision !== vehicle.__v) return Promise.reject(new Error('Vehicle changed. Refresh transport before trying again'));
      vehicle = { ...vehicle, driverName: options.body.driverName, __v: vehicle.__v + 1 };
      return Promise.resolve({ record: vehicle });
    }
    return Promise.resolve({
      records: path.startsWith('/api/transport/vehicles') ? [vehicle] : [],
      page: 1, totalPages: 1, total: 0, timeZone: 'UTC'
    });
  });
  render(<TransportWorkspace role="admin" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit vehicle' }));
  vehicle = { ...vehicle, driverName: 'Other administrator edit', __v: 1 };
  fireEvent.click(screen.getByRole('button', { name: 'Save vehicle and route' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Vehicle changed');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh transport' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Edit vehicle' })).toBeEnabled());
  expect(screen.getByRole('heading', { name: 'Add vehicle and route' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'Driver name' })).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Edit vehicle' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Driver name' }), { target: { value: 'Final driver' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save vehicle and route' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Vehicle and route saved.');
  expect(revisions).toEqual([0, 1]);
  expect(screen.getByRole('cell', { name: /Final driver/ })).toBeVisible();
});
