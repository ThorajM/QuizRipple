import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { currencyDigits, formatMinorMoney, parseMinorMoney, schoolCurrencies, schoolRequest } from '../../shared/schoolApi';
import FinanceTransactionForm from './FinanceTransactionForm';

const categoryBlank = { name: '', description: '', status: 'active' };
const itemBlank = { categoryId: '', name: '', amount: '' };
const planBlank = { name: '', classId: '', currency: 'INR', dueOn: '', status: 'active' };
const issueBlank = { studentEmail: '', planId: '', invoiceNumber: '', discount: '0', discountType: 'discount', discountReason: '' };
function Pages({ data, name, onPage }) {
  return data && <div className="school-module-tabs"><button disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous {name} page</button><span>{name} page {data.page} of {data.totalPages}</span><button disabled={data.page >= data.totalPages} onClick={() => onPage(data.page + 1)}>Next {name} page</button></div>;
}

export default function FinanceWorkspace({ role, students = [], initialStudentId = '' }) {
  const admin = role === 'admin';
  const [studentId, setStudentId] = useState(initialStudentId);
  const [status, setStatus] = useState('all');
  const [view, setView] = useState('invoices');
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState(null);
  const [plans, setPlans] = useState(null);
  const [academics, setAcademics] = useState(null);
  const [category, setCategory] = useState({ ...categoryBlank });
  const [categoryEdit, setCategoryEdit] = useState(null);
  const [plan, setPlan] = useState({ ...planBlank });
  const [planEdit, setPlanEdit] = useState(null);
  const [items, setItems] = useState([{ ...itemBlank }]);
  const [issue, setIssue] = useState({ ...issueBlank });
  const [detail, setDetail] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [reportDates, setReportDates] = useState({ from: '', to: '' });
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [transactionBusy, setTransactionBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const fetchData = useCallback(async (invoicePage = 1, categoryPage = 1, planPage = 1) => {
    const query = new URLSearchParams({ page: invoicePage, status, ...(role !== 'student' && studentId ? { studentId } : {}) });
    const [invoices, nextCategories, nextPlans, nextAcademics] = await Promise.all([
      role === 'parent' && !studentId ? null : schoolRequest(`/api/finance/invoices?${query}`),
      admin ? schoolRequest(`/api/finance/categories?page=${categoryPage}`) : null,
      admin ? schoolRequest(`/api/finance/plans?page=${planPage}`) : null,
      admin ? schoolRequest('/api/academics') : null
    ]);
    return { invoices, nextCategories, nextPlans, nextAcademics };
  }, [admin, role, status, studentId]);
  const apply = useCallback(result => {
    setData(result.invoices); setCategories(result.nextCategories); setPlans(result.nextPlans); setAcademics(result.nextAcademics);
  }, []);
  useEffect(() => {
    let active = true;
    setBusy(true); setError(''); setData(null); setDetail(null);
    fetchData().then(result => { if (active) apply(result); }).catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [fetchData, apply]);
  const refresh = async (invoicePage = data?.page || 1, categoryPage = categories?.page || 1, planPage = plans?.page || 1) =>
    apply(await fetchData(invoicePage, categoryPage, planPage));
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); } catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const selectedPlan = plans?.records.find(record => record._id === issue.planId && record.status === 'active');
  const readInvoice = async id => (await schoolRequest(`/api/finance/invoices/${id}${role === 'parent' ? `?${new URLSearchParams({ studentId })}` : ''}`)).record;
  const className = id => {
    const grade = academics?.classes.find(grade => grade._id === id);
    return grade ? `${grade.name} / ${academics.years.find(year => year._id === grade.academicYearId)?.name || 'Academic year'}` : 'Class not on current setup';
  };
  const blocked = busy || transactionBusy;
  return <section>
    <h2>School fees</h2>
    <p>Saved fee invoices, school-recorded cash/bank receipts and refunds. There is no online payment collection or automatic late-fee charge.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    {busy && <p role="status">Loading fee records...</p>}
    <fieldset disabled={blocked} className="school-request-fields">
      <div className="school-module-tabs">
        <button onClick={() => perform(async () => { await refresh(); if (detail) setDetail(await readInvoice(detail._id)); })}>Refresh fees</button>
        {admin && [['invoices', 'Invoices and receipts'], ['setup', 'Fee setup'], ['report', 'Collection report']].map(([value, label]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}
      </div>
      {(data?.legacyCount > 0 || categories?.legacyCount > 0 || plans?.legacyCount > 0) && <p role="status">Older finance records need administrator reconciliation. Their unvalidated amounts are not included in these balances.</p>}
      {admin && view === 'setup' && <>
        <form className="school-panel school-form" onSubmit={event => {
          event.preventDefault();
          perform(async () => {
            await schoolRequest(`/api/finance/categories${categoryEdit ? `/${categoryEdit._id}` : ''}`, { method: categoryEdit ? 'PATCH' : 'POST',
              body: { ...category, ...(categoryEdit ? { revision: categoryEdit.__v } : {}) } });
            setCategoryEdit(null); setCategory({ ...categoryBlank }); await refresh();
          }, 'Fee category saved.');
        }}><h3>{categoryEdit ? 'Edit fee category' : 'Create fee category'}</h3>
          <label>Fee category name<input required maxLength={80} value={category.name} onChange={event => setCategory({ ...category, name: event.target.value })} /></label>
          <label>Fee category description<textarea maxLength={500} value={category.description} onChange={event => setCategory({ ...category, description: event.target.value })} /></label>
          <label>Fee category status<select value={category.status} onChange={event => setCategory({ ...category, status: event.target.value })}><option value="active">active</option><option value="archived">archived</option></select></label>
          <button className="school-primary">Save fee category</button>
          {categoryEdit && <button type="button" onClick={() => { setCategoryEdit(null); setCategory({ ...categoryBlank }); }}>Cancel category editing</button>}
        </form>
        <section className="school-panel"><h3>Saved fee categories</h3>
          {categories?.records.map(record => <p key={record._id}>{record.name} ({record.status}) <button onClick={() => {
            setCategoryEdit(record); setCategory({ name: record.name, description: record.description, status: record.status });
          }}>Edit category: {record.name}</button></p>)}
          {!categories?.records.length && <p>No fee categories saved.</p>}
          <Pages data={categories} name="category" onPage={page => perform(() => refresh(data?.page || 1, page))} />
        </section>
        <form className="school-panel school-form" onSubmit={event => {
          event.preventDefault();
          perform(async () => {
            await schoolRequest(`/api/finance/plans${planEdit ? `/${planEdit._id}` : ''}`, { method: planEdit ? 'PATCH' : 'POST', body: {
              ...plan, dueOn: plan.dueOn || data.schoolToday, items: items.map(item => ({ categoryId: item.categoryId, name: item.name, amountMinor: parseMinorMoney(item.amount, plan.currency) })),
              ...(planEdit ? { revision: planEdit.__v } : {})
            } });
            setPlanEdit(null); setPlan({ ...planBlank }); setItems([{ ...itemBlank }]); await refresh();
          }, 'Fee plan saved. Previously issued invoices have not changed.');
        }}><h3>{planEdit ? 'Edit class fee plan' : 'Create class fee plan'}</h3>
          <label>Fee plan name<input required maxLength={80} value={plan.name} onChange={event => setPlan({ ...plan, name: event.target.value })} /></label>
          <label>Fee plan class<select required value={plan.classId} onChange={event => setPlan({ ...plan, classId: event.target.value })}><option value="">Choose class and academic year</option>{academics?.classes.map(grade => <option key={grade._id} value={grade._id}>{className(grade._id)}</option>)}</select></label>
          <label>Fee currency<select value={plan.currency} onChange={event => setPlan({ ...plan, currency: event.target.value })}>{schoolCurrencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
          <label>Fee due date<input required type="date" value={plan.dueOn || data?.schoolToday || ''} onChange={event => setPlan({ ...plan, dueOn: event.target.value })} /></label>
          <p>Amounts use {currencyDigits(plan.currency)} decimal places for {plan.currency}. Choose categories from the displayed category page. Archive instead of deleting financial setup.</p>
          {items.map((item, index) => <fieldset key={index}><legend>Fee line {index + 1}</legend>
            <label>Line {index + 1} category<select required value={item.categoryId} onChange={event => setItems(items.map((item, position) => position === index ? { ...item, categoryId: event.target.value } : item))}><option value="">Choose category</option>
              {item.categoryId && !categories?.records.some(category => category._id === item.categoryId) && <option value={item.categoryId}>Saved category (not on this page)</option>}
              {categories?.records.filter(category => category.status === 'active' || category._id === item.categoryId).map(category => <option key={category._id} value={category._id}>{category.name} ({category.status})</option>)}
            </select></label>
            <label>Line {index + 1} name<input required maxLength={80} value={item.name} onChange={event => setItems(items.map((item, position) => position === index ? { ...item, name: event.target.value } : item))} /></label>
            <label>Line {index + 1} amount ({plan.currency})<input required inputMode="decimal" maxLength={24} value={item.amount} onChange={event => setItems(items.map((item, position) => position === index ? { ...item, amount: event.target.value } : item))} /></label>
            <button type="button" disabled={items.length === 1} onClick={() => setItems(items.filter((item, position) => position !== index))}>Remove fee line {index + 1}</button>
          </fieldset>)}
          <button type="button" disabled={items.length >= 25} onClick={() => setItems([...items, { ...itemBlank }])}>Add fee line</button>
          <label>Fee plan status<select value={plan.status} onChange={event => setPlan({ ...plan, status: event.target.value })}><option value="active">active</option><option value="archived">archived</option></select></label>
          <button className="school-primary" disabled={!data}>Save class fee plan</button>
          {planEdit && <button type="button" onClick={() => { setPlanEdit(null); setPlan({ ...planBlank }); setItems([{ ...itemBlank }]); }}>Cancel plan editing</button>}
        </form>
      </>}
      {admin && ['setup', 'invoices'].includes(view) && <section className="school-panel"><h3>Saved class fee plans</h3>
        <WorkspaceTable label="Fee plans"><thead><tr><th>Plan / class</th><th>Amount / due date</th><th>Status</th><th>Action</th></tr></thead><tbody>{plans?.records.map(record => <tr key={record._id}>
          <td>{record.name}<br />{className(record.classId)}</td><td>{formatMinorMoney(record.totalMinor, record.currency)}<br />{record.dueOn}</td><td>{record.status}</td>
          <td><button onClick={() => {
            setView('setup'); setPlanEdit(record); setPlan(Object.fromEntries(Object.keys(planBlank).map(key => [key, record[key]])));
            setItems(record.items.map(item => ({ categoryId: item.categoryId, name: item.name, amount: (item.amountMinor / 10 ** currencyDigits(record.currency)).toFixed(currencyDigits(record.currency)) })));
          }}>Edit plan: {record.name}</button></td>
        </tr>)}</tbody></WorkspaceTable>
        {!plans?.records.length && <p>No fee plans saved. Open Fee setup to create categories and a class plan.</p>}
        <Pages data={plans} name="plan" onPage={page => perform(async () => { setIssue({ ...issue, planId: '' }); await refresh(data?.page || 1, categories?.page || 1, page); })} />
      </section>}
      {admin && view === 'report' && <section className="school-panel"><h3>Actual collections and refunds</h3>
        <form className="school-form" onSubmit={event => {
          event.preventDefault();
          perform(async () => setReport(await schoolRequest(`/api/finance/reports/collections?${new URLSearchParams({ from: reportDates.from || data.schoolToday, to: reportDates.to || data.schoolToday })}`)));
        }}>
          <label>Collection report from<input required type="date" max={data?.schoolToday} value={reportDates.from || data?.schoolToday || ''} onChange={event => { setReport(null); setReportDates({ ...reportDates, from: event.target.value }); }} /></label>
          <label>Collection report through<input required type="date" max={data?.schoolToday} value={reportDates.to || data?.schoolToday || ''} onChange={event => { setReport(null); setReportDates({ ...reportDates, to: event.target.value }); }} /></label>
          <button disabled={!data}>Load collection report</button>
        </form>
        <p>Up to 366 school-calendar days. Dates refer to actual receipts/refunds, including history of subsequently voided invoices. Currencies are not combined.</p>
        {report && <><p>{report.from} through {report.to}</p>{!report.receipts.length && !report.refunds.length && <p>No transactions in this period.</p>}
          {[...new Set([...report.receipts, ...report.refunds].map(row => row._id))].map(currency => {
            const received = report.receipts.find(row => row._id === currency)?.amountMinor || 0;
            const refunded = report.refunds.find(row => row._id === currency)?.amountMinor || 0;
            return <p key={currency}>{currency}: received {formatMinorMoney(received, currency)}, refunded {formatMinorMoney(refunded, currency)}, net {formatMinorMoney(received - refunded, currency)}.</p>;
          })}</>}
      </section>}
      {(!admin || view === 'invoices') && <>
        {admin && <form className="school-panel school-form" onSubmit={event => {
          event.preventDefault();
          perform(async () => {
            if (!selectedPlan) throw new Error('Choose an active fee plan from the displayed plan page');
            await schoolRequest('/api/finance/invoices', { method: 'POST', body: {
              studentEmail: issue.studentEmail, planId: selectedPlan._id, planRevision: selectedPlan.__v, invoiceNumber: issue.invoiceNumber,
              discountMinor: parseMinorMoney(issue.discount, selectedPlan.currency), discountType: issue.discountType, discountReason: issue.discountReason
            } });
            setIssue({ ...issueBlank, planId: issue.planId }); await refresh(1);
          }, 'Student invoice issued. Its saved charges and school/student details are immutable.');
        }}><h3>Issue student fee invoice</h3>
          <label>Fee student school email<input required type="email" maxLength={254} value={issue.studentEmail} onChange={event => setIssue({ ...issue, studentEmail: event.target.value })} /></label>
          <label>Invoice fee plan<select required value={issue.planId} onChange={event => setIssue({ ...issue, planId: event.target.value, discount: '0' })}><option value="">Choose an active plan from this page</option>{plans?.records.filter(record => record.status === 'active').map(record => <option key={record._id} value={record._id}>{record.name} / {className(record.classId)} / {formatMinorMoney(record.totalMinor, record.currency)}</option>)}</select></label>
          <label>School-local invoice number<input maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9.\/\-]{0,39}" value={issue.invoiceNumber} onChange={event => setIssue({ ...issue, invoiceNumber: event.target.value })} /></label>
          <p>Blank generates a number. The school code is always prefixed. A student needs one active enrollment matching the plan class/year; only one issued invoice per student/plan is permitted.</p>
          <label>Discount or scholarship amount ({selectedPlan?.currency || 'plan currency'})<input required inputMode="decimal" maxLength={24} value={issue.discount} onChange={event => setIssue({ ...issue, discount: event.target.value })} /></label>
          <label>Reduction type<select value={issue.discountType} onChange={event => setIssue({ ...issue, discountType: event.target.value })}><option value="discount">Discount</option><option value="scholarship">Scholarship</option></select></label>
          <label>Discount/scholarship reason<textarea maxLength={500} value={issue.discountReason} onChange={event => setIssue({ ...issue, discountReason: event.target.value })} /></label>
          <button className="school-primary" disabled={!data}>Issue fee invoice</button>
        </form>}
        <section className="school-panel"><h3>Student fee statement</h3><div className="school-form">
          {role !== 'student' && <label>Fee statement student<select value={studentId} onChange={event => { setData(null); setDetail(null); setStudentId(event.target.value); }}><option value="">{admin ? 'All school students' : 'Choose verified child'}</option>{students.map(child => <option key={child._id} value={child._id}>{child.name} / {child.email}</option>)}</select></label>}
          <label>Invoice status<select value={status} onChange={event => { setData(null); setDetail(null); setStatus(event.target.value); }}>{['all', 'unpaid', 'partial', 'paid', 'overdue', 'voided'].map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
          {data?.summary.map(row => <p key={row._id}>{row._id}: {row.count} matching invoices; non-void charges {formatMinorMoney(row.invoicedMinor, row._id)}; net received {formatMinorMoney(row.netPaidMinor, row._id)}; outstanding {formatMinorMoney(row.balanceMinor, row._id)}.</p>)}
          {data && !data.records.length && <p>No invoices match this selection.</p>}
          <WorkspaceTable label="Fee invoices"><thead><tr><th>Invoice / student</th><th>Due / status</th><th>Charges / balance</th><th>Details</th></tr></thead><tbody>{data?.records.map(record => <tr key={record._id}>
            <td>{record.invoiceNumber}<br />{record.snapshot.studentName}</td><td>{record.dueOn}<br />{record.paymentStatus}</td><td>{formatMinorMoney(record.totalMinor, record.currency)}<br />Balance: {formatMinorMoney(record.balanceMinor, record.currency)}</td>
            <td><button onClick={() => perform(async () => { setDetail(await readInvoice(record._id)); setVoidReason(''); })}>Open invoice: {record.invoiceNumber}</button></td>
          </tr>)}</tbody></WorkspaceTable>
          <Pages data={data} name="invoice" onPage={page => perform(() => refresh(page))} />
        </section>
        {detail && <section className="school-panel school-long-text"><h3>Invoice {detail.invoiceNumber}</h3>
          <button onClick={() => setDetail(null)}>Close invoice details</button>
          <p>{detail.snapshot.studentName} / {detail.snapshot.studentEmail}<br />{detail.snapshot.className} / {detail.snapshot.yearName}<br />{detail.snapshot.planName}</p>
          <p>Issued {detail.issuedOn}; due {detail.dueOn}; {detail.paymentStatus}.</p>
          <ul>{detail.items.map((item, index) => <li key={index}>{item.name}: {formatMinorMoney(item.amountMinor, detail.currency)}</li>)}</ul>
          <p>Original charges: {formatMinorMoney(detail.amountMinor, detail.currency)}. {detail.discountType}: {formatMinorMoney(detail.discountMinor, detail.currency)} {detail.discountReason}</p>
          <p>Payable: {formatMinorMoney(detail.totalMinor, detail.currency)}. Net received: {formatMinorMoney(detail.netPaidMinor, detail.currency)}. Outstanding: {formatMinorMoney(detail.balanceMinor, detail.currency)}.</p>
          {detail.state === 'voided' && <p role="status">VOIDED: {detail.voidReason}. Historical receipts/refunds are retained.</p>}
          <h4>Saved receipts and refunds</h4>
          {!detail.payments.length && <p>No receipts recorded. A full scholarship does not generate a cash receipt.</p>}
          {detail.payments.map(payment => <article key={payment._id} className="school-panel">
            <p>{payment.receiptNumber}: {formatMinorMoney(payment.amountMinor, detail.currency)} on {payment.receivedOn}, {payment.method} {payment.bankReference}.</p>
            <p>Recorded by {payment.recorderName}; refunded {formatMinorMoney(payment.refundedMinor, detail.currency)}. {payment.note}</p>
            <a href={`/fees/invoices/${detail._id}/receipts/${payment._id}${role === 'parent' ? `?${new URLSearchParams({ studentId })}` : ''}`} target="_blank" rel="noopener noreferrer">Open saved receipt</a>
            {payment.refunds.map(refund => <p key={refund._id}>Refund: {formatMinorMoney(refund.amountMinor, detail.currency)} on {refund.refundedOn}, {refund.method} {refund.bankReference}. {refund.reason} (recorded by {refund.recorderName}).</p>)}
          </article>)}
          {admin && <FinanceTransactionForm key={detail._id} record={detail} today={data.schoolToday} onBusyChange={setTransactionBusy}
            onReview={async () => setDetail(await readInvoice(detail._id))}
            onSaved={record => { setDetail(record); perform(() => refresh(), 'Transaction saved. The ledger contains the confirmed receipt or refund.'); }} />}
          {admin && detail.state === 'issued' && <form className="school-form" onSubmit={event => {
            event.preventDefault();
            perform(async () => {
              const result = await schoolRequest(`/api/finance/invoices/${detail._id}/void`, { method: 'PATCH', body: { revision: detail.__v, reason: voidReason } });
              setDetail(result.record); setVoidReason(''); await refresh();
            }, 'Invoice voided; its original ledger remains available.');
          }}><h4>Void an incorrect invoice</h4><p>All recorded funds must be refunded first. This cannot delete or rewrite history.</p>
            <label>Invoice void reason<textarea required maxLength={500} value={voidReason} onChange={event => setVoidReason(event.target.value)} /></label>
            <button disabled={detail.netPaidMinor !== 0}>Void refunded/unpaid invoice</button>
          </form>}
        </section>}
      </>}
    </fieldset>
  </section>;
}
