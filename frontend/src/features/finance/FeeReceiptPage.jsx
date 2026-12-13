import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { formatMinorMoney, schoolRequest } from '../../shared/schoolApi';
import './Fees.css';

export default function FeeReceiptPage() {
  const { id, paymentId } = useParams();
  const [query] = useSearchParams();
  const studentId = query.get('studentId') || '';
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setBusy(true); setRecord(null); setError('');
    schoolRequest(`/api/finance/invoices/${id}${studentId ? `?${new URLSearchParams({ studentId })}` : ''}`)
      .then(result => {
        if (!result.record.payments.some(payment => payment._id === paymentId)) throw new Error('Receipt not found on this invoice');
        if (active) setRecord(result.record);
      }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [id, paymentId, studentId]);
  const payment = record?.payments.find(payment => payment._id === paymentId);
  return <main className="fee-receipt-page">
    <div className="fee-receipt-toolbar"><Link to="/school">Back to school workspace</Link>{payment && <button onClick={() => window.print()}>Print receipt / Save as PDF</button>}</div>
    {busy && <p role="status">Loading private receipt...</p>}
    {error && <p role="alert">{error}</p>}
    {payment && <article className="fee-receipt-sheet">
      <header><h1>{record.snapshot.schoolName}</h1><p>{record.snapshot.schoolAddress}</p><p>{record.snapshot.schoolContact}</p></header>
      <h2>School-recorded payment receipt</h2>
      {record.state === 'voided' && <p><strong>INVOICE VOIDED.</strong> Original payment and refund history retained below.</p>}
      <p><strong>Receipt:</strong> {payment.receiptNumber}<br /><strong>Invoice:</strong> {record.invoiceNumber}<br /><strong>Received:</strong> {payment.receivedOn}</p>
      <p><strong>Student:</strong> {record.snapshot.studentName}<br />{record.snapshot.studentEmail}<br />{record.snapshot.className} / {record.snapshot.yearName}</p>
      <p><strong>Fee plan:</strong> {record.snapshot.planName}</p>
      <ul>{record.items.map((item, index) => <li key={index}>{item.name}: {formatMinorMoney(item.amountMinor, record.currency)}</li>)}</ul>
      <p>Original invoice charges: {formatMinorMoney(record.amountMinor, record.currency)}<br />
        {record.discountType}: {formatMinorMoney(record.discountMinor, record.currency)}. {record.discountReason}<br />
        Invoice payable: {formatMinorMoney(record.totalMinor, record.currency)}</p>
      <p><strong>Original amount received:</strong> {formatMinorMoney(payment.amountMinor, record.currency)}<br />
        <strong>Method:</strong> {payment.method}{payment.bankReference && <><br /><strong>Bank reference:</strong> {payment.bankReference}</>}<br />
        <strong>Recorded by:</strong> {payment.recorderName}<br /><strong>Recorded at:</strong> {new Date(payment.recordedAt).toISOString()}</p>
      {payment.note && <p>Receipt note: {payment.note}</p>}
      <section><h3>Current refund history for this receipt</h3>
        <p>Refunded: {formatMinorMoney(payment.refundedMinor, record.currency)}. Retained: {formatMinorMoney(payment.amountMinor - payment.refundedMinor, record.currency)}.</p>
        {payment.refunds.map(refund => <p key={refund._id}>{refund.refundedOn}: {formatMinorMoney(refund.amountMinor, record.currency)}, {refund.method} {refund.bankReference}. {refund.reason} (recorded by {refund.recorderName}).</p>)}
      </section>
      <footer>This is a school-recorded offline transaction, not payment-gateway verification or a digitally signed tax invoice. Original receipt amounts are not changed by refunds. Reopen this private page to see the latest refund history.</footer>
    </article>}
  </main>;
}
