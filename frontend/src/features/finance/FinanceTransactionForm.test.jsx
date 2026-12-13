import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import FinanceTransactionForm from './FinanceTransactionForm';
import { parseMinorMoney } from '../../shared/schoolApi';

test('decimal money parsing uses exact currency precision and rejects rounding or exponents', () => {
  expect(parseMinorMoney('0.29', 'INR')).toBe(29);
  expect(parseMinorMoney('12.35', 'INR')).toBe(1235);
  expect(parseMinorMoney('12', 'JPY')).toBe(12);
  expect(parseMinorMoney('12.345', 'KWD')).toBe(12345);
  expect(parseMinorMoney('1000000.00', 'INR')).toBe(100000000);
  for (const [value, currency] of [['1.005', 'INR'], ['1.0', 'JPY'], ['1e2', 'INR'], ['-1', 'INR'], ['1000000.01', 'INR'], ['', 'INR']]) {
    expect(() => parseMinorMoney(value, currency)).toThrow();
  }
});

test('a failed transaction locks its payload and restores the same retry key after remount', async () => {
  const originalFetch = global.fetch;
  const descriptor = Object.getOwnPropertyDescriptor(window, 'crypto');
  Object.defineProperty(window, 'crypto', { configurable: true, value: { randomUUID: () => '11111111-2222-4333-8444-555555555555' } });
  const record = { _id: 'invoice', __v: 4, currency: 'INR', state: 'issued', balanceMinor: 50000, payments: [] };
  const saved = jest.fn(), review = jest.fn(), busy = jest.fn();
  const props = { record, today: '2026-01-02', onSaved: saved, onReview: review, onBusyChange: busy };
  const key = 'schoolsphere-finance-pending:invoice';
  sessionStorage.removeItem(key);
  global.fetch = jest.fn().mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'Connection interrupted' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ record: { ...record, __v: 5, balanceMinor: 37655 } }) });
  try {
    const mounted = render(<FinanceTransactionForm {...props} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Transaction amount (INR)' }), { target: { value: '123.45' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Save verified transaction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
    expect(screen.getByRole('textbox', { name: 'Transaction amount (INR)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save verified transaction' })).toBeDisabled();
    const originalBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(originalBody.amountMinor).toBe(12345);
    expect(originalBody.revision).toBe(4);
    expect(JSON.parse(sessionStorage.getItem(key)).body).toEqual(originalBody);
    mounted.unmount();
    render(<FinanceTransactionForm {...props} record={{ ...record, __v: 5 }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry the same transaction' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual(originalBody);
    expect(sessionStorage.getItem(key)).toBeNull();
  } finally {
    global.fetch = originalFetch;
    sessionStorage.removeItem(key);
    if (descriptor) Object.defineProperty(window, 'crypto', descriptor);
    else delete window.crypto;
  }
});
