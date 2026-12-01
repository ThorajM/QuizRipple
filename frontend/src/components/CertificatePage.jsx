import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { API, schoolRequest } from '../schoolApi';
import '../styles/Certificates.css';

export default function CertificatePage({ verify = false }) {
  const { id, code } = useParams();
  const [query] = useSearchParams();
  const studentId = query.get('studentId') || '';
  const navigate = useNavigate();
  const [input, setInput] = useState(code || '');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setData(null); setError(''); setInput(code || ''); setBusy(false);
    if (verify && !code) return;
    setBusy(true);
    const load = async () => {
      if (!verify) return schoolRequest(`/api/certificates/records/${id}${studentId ? `?${new URLSearchParams({ studentId })}` : ''}`);
      const response = await fetch(`${API}/api/certificates/verify/${encodeURIComponent(code)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Certificate verification failed');
      return result;
    };
    load().then(result => { if (active) setData(result); }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [verify, id, code, studentId]);
  const record = data?.record;
  return <main className="certificate-page">
    <div className="certificate-toolbar"><Link to="/">SchoolSphere home</Link></div>
    {verify ? <>
      <h1>Verify a school certificate</h1>
      <p>The code reveals the recipient, issuing school, number, title and registry status. It does not expose private certificate text or provide a digital signature.</p>
      <form className="certificate-toolbar" onSubmit={event => { event.preventDefault(); navigate(`/certificates/verify/${encodeURIComponent(input.trim().toUpperCase())}`); }}>
        <label>Certificate verification code<input required maxLength={32} pattern="[A-Fa-f0-9]{32}" value={input} onChange={event => setInput(event.target.value)} /></label>
        <button disabled={busy}>Check certificate</button>
      </form>
      {data?.certificate && <section className="certificate-sheet">
        <h2>{data.valid ? 'Issued record found' : 'Certificate is not currently valid'}</h2>
        <p><strong>Status:</strong> {data.certificate.status}</p>
        <p><strong>School:</strong> {data.certificate.schoolName}</p>
        <p><strong>Recipient:</strong> {data.certificate.studentName}</p>
        <p><strong>Certificate:</strong> {data.certificate.title}</p>
        <p><strong>Number:</strong> {data.certificate.certificateNumber}</p>
        <p><strong>Issued:</strong> {data.certificate.issueDate.slice(0, 10)}</p>
      </section>}
    </> : record && <>
      <div className="certificate-toolbar"><button disabled={record.status !== 'issued'} onClick={() => window.print()}>Print / Save as PDF</button><p>Use your browser's print dialog and choose Save as PDF. This copy has no digital signature.</p></div>
      <article className="certificate-sheet">
        {record.status === 'revoked' && <p className="certificate-revoked">REVOKED: {record.revocationReason}</p>}
        <header><h1>{record.snapshot.schoolName}</h1><p>{record.snapshot.schoolAddress}</p><p>{record.snapshot.schoolContact}</p></header>
        <h2>{record.snapshot.title}</h2>
        <p><strong>Certificate number:</strong> {record.certificateNumber}</p>
        <p><strong>Issue date:</strong> {record.issueDate.slice(0, 10)}</p>
        <p><strong>Issued to:</strong> {record.snapshot.studentName}</p>
        <p><strong>Enrollment at generation:</strong> {record.snapshot.className}</p>
        <div className="certificate-body">{record.snapshot.body}</div>
        <footer><p><strong>{record.snapshot.signatoryName}</strong><br />{record.snapshot.signatoryTitle}</p>
          <p>Verification code: {record.verificationCode}</p>
          <p>{window.location.origin}/certificates/verify/{record.verificationCode}</p>
          <p>Verify the current registry status before accepting this copy.</p>
        </footer>
      </article>
    </>}
    {busy && <p role="status">Loading certificate record...</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}
