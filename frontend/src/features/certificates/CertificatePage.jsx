import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, BadgeCheck, CheckCircle2, CircleX, Printer, ShieldCheck } from 'lucide-react';
import { API, schoolRequest } from '../../shared/schoolApi';
import { SiteHeader, SiteFooter } from '../../shared/SiteFrame';
import { DocumentArt } from '../../shared/SchoolArt';
import './Certificates.css';

function verificationCode(value) {
  const text = value.trim();
  const link = text.match(/^(?:https?:\/\/[^/]+)?\/certificates\/verify\/([a-f0-9]{32})\/?(?:[?#].*)?$/i);
  return (link?.[1] || text.replace(/[\s-]/g, '')).toUpperCase();
}

const isCode = value => /^[A-F0-9]{32}$/i.test(value);

function VerificationResult({ data }) {
  const { valid, certificate: item } = data;
  const unavailable = item.status === 'school-unavailable';
  return <section className={`registry-result ${valid ? 'match' : 'invalid'}`}>
    <header>{valid ? <CheckCircle2/> : <CircleX/>}<h2>{valid ? 'Issued record found' : 'Certificate is not currently valid'}</h2></header>
    <p>{valid ? 'Compare these details with the certificate you received.' : unavailable
      ? 'The issuing school is currently unavailable. Contact the school to confirm this document.'
      : 'The issuing school has revoked this certificate. Contact the school for assistance.'}</p>
    <dl>{[
      ['Status', unavailable ? 'School unavailable' : valid ? 'Issued' : 'Revoked'],
      ['School',item.schoolName], ['Recipient',item.studentName], ['Certificate',item.title],
      ['Number',item.certificateNumber], ['Issued',item.issueDate.slice(0,10)]
    ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

export default function CertificatePage({ verify = false }) {
  const { id, code } = useParams();
  const [query] = useSearchParams();
  const studentId = query.get('studentId') || '';
  const navigate = useNavigate();
  const [input, setInput] = useState(code || '');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const feedback = React.useRef(null);
  useEffect(() => {
    if (verify && (error || data)) feedback.current?.scrollIntoView?.({ block:'nearest' });
  }, [verify, error, data]);
  const invalid = 'Enter the 32-character code from the certificate. It uses digits 0–9 and letters A–F.';
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null); setError(''); setInput(code || ''); setBusy(false);
    if (verify && !code) return;
    if (verify && !isCode(code)) { setError(invalid); return; }
    setBusy(true);
    const timeout = setTimeout(() => controller.abort(), 15000);
    const load = async () => {
      if (!verify) return schoolRequest(`/api/certificates/records/${id}${studentId ? `?${new URLSearchParams({ studentId })}` : ''}`, { signal: controller.signal });
      const response = await fetch(`${API}/api/certificates/verify/${code}`, { signal: controller.signal, cache:'no-store' });
      if (response.status === 404) throw new Error('No certificate found. Check the code against the original or contact the issuing school.');
      if (!response.ok) throw new Error('The registry is unavailable. Please try again.');
      const result = await response.json();
      if (!result?.certificate || typeof result.valid !== 'boolean'
        || typeof result.certificate.issueDate !== 'string'
        || !['issued','revoked','school-unavailable'].includes(result.certificate.status)
        || result.valid !== (result.certificate.status === 'issued')) throw new Error('Incomplete verification response. Please try again.');
      return result;
    };
    load().then(result => { if (active) setData(result); }).catch(err => {
      if (active) setError(err instanceof TypeError || err.name === 'AbortError' ? 'Could not reach the school registry. Check your connection and try again.' : err.message);
    }).finally(() => { clearTimeout(timeout); if (active) setBusy(false); });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [verify, id, code, studentId, retry]);

  const check = event => {
    event.preventDefault();
    const next = verificationCode(input);
    if (!isCode(next)) { setData(null); setError(invalid); return; }
    setInput(next);
    if (next === code) setRetry(previous => previous + 1);
    else navigate(`/certificates/verify/${next}`);
  };
  const clear = () => {
    setInput(''); setData(null); setError('');
    if (code) navigate('/certificates/verify', { replace:true });
    document.getElementById('registry-code')?.focus();
  };

  if (verify) return <div className="ss-site public-page">
    <SiteHeader current="verify"/>
    <main className="verify-view ss-wrap">
      <div className="verify-intro">
        <DocumentArt kind="verify"/>
        <p className="ss-kicker"><ShieldCheck size={18}/> School registry</p>
        <h1>Verify a school <em>certificate</em></h1>
        <p>Check the issuing school, recipient and current status against the school’s records.</p>
      </div>
      <section className="verify-panel">
        <form onSubmit={check} noValidate>
          <label htmlFor="registry-code">Certificate verification code</label>
          <p id="code-guide">Find the 32-character code at the bottom of the certificate, or paste the verification link.</p>
          <input id="registry-code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="code-guide"
            aria-invalid={error === invalid} readOnly={busy} placeholder="Enter code or paste link" value={input}
            onChange={event => { setInput(event.target.value); setError(''); setData(null); }}/>
          <div className="verify-actions">
            <button className="ss-button ss-button-dark" disabled={busy}>Check certificate <ArrowRight aria-hidden="true" size={18}/></button>
            {(input || code) && <button type="button" onClick={clear}>Clear</button>}
          </div>
        </form>
        <div ref={feedback} className="verify-feedback" aria-live="polite">
          {busy && <p role="status">Checking the school registry…</p>}
          {error && <p role="alert" className="verify-error"><AlertCircle size={18}/>{error}</p>}
          {data?.certificate && <VerificationResult data={data}/>}
        </div>
        <div className="verify-note"><BadgeCheck size={21}/><p>Anyone with this code can see the registry details. Private certificate text stays hidden. This check does not provide a digital signature.</p></div>
      </section>
    </main>
    <SiteFooter/>
  </div>;

  const record = data?.record;
  return <main className="certificate-page">
    <div className="certificate-toolbar"><Link to={studentId ? '/parent' : '/school?view=certificates'}>← Back to workspace</Link>
      {record && <button disabled={record.status !== 'issued'} onClick={() => window.print()}><Printer size={17}/> Print / Save as PDF</button>}
    </div>
    {busy && <p role="status">Loading certificate record…</p>}
    {error && <p role="alert">{error} <button onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
    {record && <article className="certificate-sheet">
      {record.status === 'revoked' && <p className="certificate-revoked">REVOKED · {record.revocationReason}</p>}
      <header><h1>{record.snapshot.schoolName}</h1><p>{record.snapshot.schoolAddress}</p><p>{record.snapshot.schoolContact}</p></header>
      <h2>{record.snapshot.title}</h2>
      <p><strong>Certificate number</strong> {record.certificateNumber}</p>
      <p><strong>Issue date</strong> {record.issueDate.slice(0, 10)}</p>
      <p><strong>Issued to</strong> {record.snapshot.studentName}</p>
      <p><strong>Enrollment at generation</strong> {record.snapshot.className}</p>
      <div className="certificate-body">{record.snapshot.body}</div>
      <footer><p><strong>{record.snapshot.signatoryName}</strong><br />{record.snapshot.signatoryTitle}</p>
        <p>Verification code · {record.verificationCode}</p>
        <Link to={`/certificates/verify/${record.verificationCode}`}>{window.location.origin}/certificates/verify/{record.verificationCode}</Link>
        <p>This copy has no digital signature. Verify the current registry status before accepting it.</p>
      </footer>
    </article>}
  </main>;
}
