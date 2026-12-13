import React, { useEffect, useState } from 'react';
import { formatMinorMoney, parseMinorMoney, schoolRequest } from '../../shared/schoolApi';

const blank = { kind: 'payment', paymentId: '', amount: '', method: 'cash', bankReference: '', on: '', note: '', confirmed: false };

export default function FinanceTransactionForm({ record, today, onSaved, onReview, onBusyChange }) {
  const [form, setForm] = useState({ ...blank });
  const [pending, setPending] = useState(null);
  const [invalidStored, setInvalidStored] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const storageKey = `schoolsphere-finance-pending:${record._id}`;
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (!saved) return;
      const entry = JSON.parse(saved);
      if (!['payment', 'refund'].includes(entry.kind) || !entry.body ||
          !/^[a-f0-9]{32}$/i.test(entry.body.idempotencyKey) || !Number.isSafeInteger(entry.body.amountMinor) ||
          (entry.kind === 'refund' && typeof entry.paymentId !== 'string')) throw new Error('Invalid saved transaction retry details');
      setPending(entry);
    } catch (error) {
      setInvalidStored(true);
      setError(`${error.message}. Review the ledger before clearing the saved entry.`);
    }
  }, [storageKey]);
  const run = async action => {
    setBusy(true); onBusyChange(true); setError(''); setMessage('');
    try { await action(); } catch (error) { setError(error.message); }
    finally { setBusy(false); onBusyChange(false); }
  };
  const send = async entry => {
    const path = `/api/finance/invoices/${record._id}/payments${entry.kind === 'refund' ? `/${entry.paymentId}/refunds` : ''}`;
    const result = await schoolRequest(path, { method: 'POST', body: entry.body });
    sessionStorage.removeItem(storageKey);
    setPending(null); setForm({ ...blank }); setReviewed(false);
    setMessage('Transaction confirmed in the saved ledger.');
    onSaved(result.record);
  };
  const submit = event => {
    event.preventDefault();
    run(async () => {
      const amountMinor = parseMinorMoney(form.amount, record.currency);
      if (!amountMinor) throw new Error('Transaction amount must be greater than zero');
      const refund = form.kind === 'refund';
      const entry = { kind: form.kind, ...(refund ? { paymentId: form.paymentId } : {}), body: {
        revision: record.__v, idempotencyKey: window.crypto.randomUUID().replace(/-/g, ''), amountMinor,
        method: form.method, bankReference: form.method === 'bank' ? form.bankReference : '', confirmed: form.confirmed,
        ...(refund ? { refundedOn: form.on || today, reason: form.note } : { receivedOn: form.on || today, note: form.note })
      } };
      sessionStorage.setItem(storageKey, JSON.stringify(entry));
      setPending(entry); setReviewed(false);
      await send(entry);
    });
  };
  const refunds = record.payments.filter(payment => payment.refundedMinor < payment.amountMinor);
  return <section className="school-panel">
    <h3>Record a verified offline transaction</h3>
    <p>This does not collect money or verify an online payment. Only record cash received/returned or a bank transaction already checked by the school.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {pending && <p role="status">Unconfirmed {pending.kind} entry: {formatMinorMoney(pending.body.amountMinor, record.currency)}. Retry uses the same saved transaction key, including after this tab is refreshed.</p>}
    {(pending || invalidStored) && <div className="school-module-tabs">
      {pending && <button disabled={busy} onClick={() => run(() => send(pending))}>Retry the same transaction</button>}
      <button disabled={busy} onClick={() => run(async () => { await onReview(); setReviewed(true); })}>Review latest ledger</button>
      <button disabled={busy || !reviewed} onClick={() => run(async () => {
        if (!window.confirm('Only clear this entry after checking whether it is already recorded. Clearing does not reverse a payment or refund.')) return;
        sessionStorage.removeItem(storageKey); setPending(null); setInvalidStored(false); setReviewed(false); setForm({ ...blank });
      })}>Clear pending entry after review</button>
    </div>}
    <form className="school-form" onSubmit={submit}><fieldset disabled={busy || !!pending || invalidStored || record.state !== 'issued'} className="school-request-fields">
      <label>Transaction type<select value={form.kind} onChange={event => setForm({ ...blank, kind: event.target.value })}><option value="payment">Receipt: money received</option><option value="refund">Refund: money returned</option></select></label>
      {form.kind === 'refund' && <label>Original receipt<select required value={form.paymentId} onChange={event => setForm({ ...form, paymentId: event.target.value })}><option value="">Select a receipt with unrefunded funds</option>{refunds.map(payment => <option key={payment._id} value={payment._id}>{payment.receiptNumber} ({formatMinorMoney(payment.amountMinor - payment.refundedMinor, record.currency)} available)</option>)}</select></label>}
      <label>Transaction amount ({record.currency})<input required inputMode="decimal" maxLength={24} value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} /></label>
      <label>Offline method<select value={form.method} onChange={event => setForm({ ...form, method: event.target.value, bankReference: '' })}><option value="cash">Cash</option><option value="bank">Verified bank transaction</option></select></label>
      {form.method === 'bank' && <label>Unique bank transaction reference<input required minLength={3} maxLength={120} value={form.bankReference} onChange={event => setForm({ ...form, bankReference: event.target.value })} /></label>}
      <label>Transaction school-calendar date<input required type="date" max={today} value={form.on || today} onChange={event => setForm({ ...form, on: event.target.value })} /></label>
      <label>{form.kind === 'refund' ? 'Refund reason' : 'Receipt note'}<textarea required={form.kind === 'refund'} maxLength={500} value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} /></label>
      <label className="school-checkbox"><input required type="checkbox" checked={form.confirmed} onChange={event => setForm({ ...form, confirmed: event.target.checked })} /> I confirm the school has completed and verified this offline transaction.</label>
      <button className="school-primary" disabled={form.kind === 'payment' ? record.balanceMinor === 0 : refunds.length === 0}>Save verified transaction</button>
    </fieldset></form>
  </section>;
}
