import React from 'react';
import { SchoolMark } from '../../shared/SiteFrame';

const palettes = { plum:'Orchard plum', forest:'Evergreen', navy:'Oxford blue', clay:'Terracotta' };
export default function SchoolIdentity({ form, setForm }) {
  const selected = form.palette || 'plum';
  return <section className="identity-panel">
    <div className="identity-preview" data-palette={selected}>
      <SchoolMark monogram={form.monogram}/>
      <div><strong>{form.name || 'Your school'}</strong><span>School workspace</span></div>
    </div>
    <div>
      <h3>School identity</h3>
      <p>Choose colours and initials for staff, students and families. Leave the initials blank to use the book crest.</p>
      <div className="identity-options" role="group" aria-label="Workspace colours">
        {Object.entries(palettes).map(([id,label]) => <button type="button" data-palette={id} key={id} aria-pressed={selected === id}
          onClick={() => setForm({ ...form, palette:id })}><i/>{label}</button>)}
      </div>
      <label>School initials (optional)<input maxLength={4} pattern="[A-Z0-9]{0,4}" placeholder="Up to 4 letters or digits"
        value={form.monogram || ''} onChange={e => setForm({ ...form, monogram:e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'') })}/></label>
    </div>
  </section>;
}
