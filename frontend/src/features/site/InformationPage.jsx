import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SiteFooter, SiteHeader } from '../../shared/SiteFrame';
import { DocumentArt } from '../../shared/SchoolArt';

const pages = {
  help: ['Help centre', 'How can we help?', 'Choose a topic to get started.', '/contact', 'Contact your school'],
  contact: ['Contact', 'Talk to your school', 'Use the phone number or email your school gave you. Include your name, class and a short description of the problem. Never send your password or a private join code.', '/help', 'Browse help'],
  404: ['Error 404', 'Page not found', 'Check the address or start again from the homepage.', '/', 'Go home'],
  unauthorized: ['Access restricted', 'Check your account', 'Open your school workspace. If you need access to a different section, contact your school administrator.', '/signin', 'Open workspace'],
  'server-error': ['Error 500', 'Service unavailable', 'The page could not load. Try opening your workspace again in a moment.', '/signin', 'Try workspace again']
};

export default function InformationPage({ kind }) {
  const [label,title,description,url,action] = pages[kind];
  return <div className="ss-site">
    <SiteHeader/>
    <main className="ss-wrap info-view">
      <div>
        <p className="ss-kicker">{label}</p><h1>{title}</h1><p>{description}</p>
        {kind === 'help' && <section aria-label="Help topics">
          <details><summary>How do I join my school?</summary><p>Ask your school administrator for a teacher or student join code. Choose <Link to="/school">Join a school</Link> and submit your details. Parents receive an account from their school.</p></details>
          <details><summary>How do I reset my password?</summary><p>Use the email address you registered with to <Link to="/forgot-password">request a password reset</Link>. Check your spam folder if the email is missing.</p></details>
          <details><summary>Where are my assessments?</summary><p>Sign in and open My Tests to see assigned assessments. For a scheduled exam, open Examinations. Check the deadline before starting.</p></details>
          <details><summary>How do I check a certificate?</summary><p>Enter the code or paste the verification link on the <Link to="/certificates/verify">certificate page</Link>. Compare the school, name, number and issue date with your copy.</p></details>
        </section>}
        {kind === 'contact' && <section aria-label="School contacts">
          <h3>School administrator</h3><p>For join codes, account access, parent links and certificate enquiries.</p>
          <h3>Class teacher</h3><p>For assignments, exam schedules and questions about your results.</p>
        </section>}
        <Link className="ss-button ss-button-dark" to={url}>{action}<ArrowRight size={17}/></Link>
      </div>
      <DocumentArt kind="terms"/>
    </main>
    <SiteFooter/>
  </div>;
}
