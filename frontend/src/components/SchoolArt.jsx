import React, { useId } from 'react';

function Star({ x, y, size, fill = '#ffc550' }) {
  return <path transform={`translate(${x} ${y}) scale(${size/20})`} fill={fill} d="M0-20Q2-2 18 0Q2 2 0 20Q-2 2-18 0Q-2-2 0-20Z"/>;
}

function Pencil() {
  return <g stroke="#30254f" strokeWidth="3" strokeLinejoin="round">
    <path fill="#ffcb60" d="M0 0h34v177l-17 36-17-36z"/>
    <path stroke="none" fill="#ef9540" d="M23 0h10v176H23z"/>
    <path stroke="none" fill="#ffec98" d="M2 0h8v176H2z"/>
    <path fill="#ffe8c0" d="M0 177l10-5 8 5 6-5 10 5-17 36z"/>
    <path fill="#30254f" d="M11 200l6 13 6-13z"/>
    <path fill="#ff896a" d="M0 0v-17a9 9 0 0 1 9-9h16a9 9 0 0 1 9 9V0z"/>
    <path fill="#fdf4db" d="M-1-2h36v15H-1z"/>
  </g>;
}

function Books() {
  return <g stroke="#30254f" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
    {[['#6043bd',0,0,0],['#ff996f',-36,-53,-3],['#ffc95c',16,-100,2]].map(([color,x,y,angle],i) =>
      <g key={color} transform={`translate(${x} ${y}) rotate(${angle} 190 25)`}>
        <path fill={color} d="M36 0H347v57H36Q9 57 9 29T36 0Z"/>
        <path fill="#fff9e7" d="M144 8h207q-12 21 0 41H144q-19-19 0-41Z"/>
        <path stroke="#d6bdaa" strokeWidth="2" d="M154 22h136m-102 12h151m-72-18h64"/>
        <path fill="none" d="M44 2q-9 25 0 53m10-53q-9 25 0 53m64-53q-9 25 0 53"/>
        {i===2 && <path fill="#e95451" d="M251 23v71l15-13 15 13V23z"/>}
        <Star x={82} y={28} size={13} fill="#fff8d8"/>
      </g>)}
  </g>;
}

function Globe() {
  const id = useId();
  return <g transform="rotate(21)">
    <clipPath id={id}><circle r="113"/></clipPath>
    <g clipPath={`url(#${id})`}>
      <circle r="113" fill="#9876ec"/>
      <path fill="#ffefd0" d="M-108-66l55-41 44-10 21 16-20 16-17-2-3 12 13 10-15 20-18 4-14 20 1 15 16 1 13 18 20 8 27 9 3 15-21 18-5 22-13 13 2 23-15-22-6-31-16-23 5-22-18-16-29-14zM30-103l62 26 33 48-20 9-15-13-7 9-14-7-9 7 18 12 31 6-14 28-17 6-2 21-15 18-14-12-5-33-20-1-10-27 13-19 16-1 4-6-17-6 5-8 11 3-6-10 18-13-20-17Z"/>
      <g fill="none" stroke="#42287c" strokeWidth="1.6" opacity=".48">
        <ellipse rx="57" ry="113"/><path d="M0-113v226M-113 0h226M-100-57Q0-27 100-57M-100 57Q0 27 100 57"/>
      </g>
      <path fill="#392766" opacity=".16" d="M54-123Q155 48-82 88L3 148l139-58 15-164z"/>
    </g>
    <g fill="none" stroke="#30254f" strokeWidth="4">
      <circle r="113"/><path d="M0-149v35m0 228v29M0-135a135 135 0 0 0 0 270" strokeWidth="7"/>
    </g>
  </g>;
}

export default function SchoolArt() {
  return <svg className="campus-art" viewBox="0 0 600 470" fill="none" aria-hidden="true">
    <path d="M79 351C-13 155 148 16 338 37c178 20 298 197 177 333-77 88-380 100-436-19" fill="var(--art-halo)"/>
    <ellipse cx="306" cy="435" rx="237" ry="16" fill="#4a3073" opacity=".13"/>
    <path stroke="var(--art-line)" strokeDasharray="6 9" strokeWidth="2" strokeLinecap="round" d="M95 320c-140-94 76-146 44-213-30-60-106 35 34 42s251-95 321-78"/>
    <g transform="translate(460 65) rotate(-14)" stroke="#30254f" strokeWidth="3" strokeLinejoin="round">
      <path d="M0 0l115-14-81 65-8-30z" fill="#ff935f"/><path d="M26 21l89-35-69 41-12 24z" fill="#f45f4d"/>
      <path d="M46 27l69-41-39 69z" fill="#ffb678"/>
    </g>
    <g transform="translate(441 190) rotate(23)"><Pencil/></g>
    <g transform="translate(533 228) rotate(33) scale(.76)"><Pencil/></g>
    <path d="M385 294h147l-18 140H403z" fill="#79cdb9" stroke="#30254f" strokeWidth="4"/>
    <path d="M414 310l10 104m25-104 3 104m32-104-5 104m30-104-9 104" stroke="#307a78" strokeWidth="3"/>
    <path fill="#30254f" d="M198 292q0-18 39-18l11-36h20l6 36q40 0 40 18z"/>
    <g transform="translate(268 161)"><Globe/></g>
    <g transform="translate(78 381)"><Books/></g>
    <Star x={84} y={215} size={41}/><Star x={131} y={250} size={16} fill="#ff8e67"/>
    <Star x={473} y={146} size={22}/><Star x={541} y={172} size={12} fill="var(--brand)"/>
    <Star x={112} y={35} size={16} fill="#93d4c2"/>
    <circle cx="53" cy="165" r="6" fill="#8462cf"/><circle cx="425" cy="104" r="6" fill="#ed7b52"/>
    <path stroke="var(--art-line)" strokeWidth="4" strokeLinecap="round" d="M402 45l14-22m0 37 23-8m101 292 24-20m-20 42 31-6"/>
  </svg>;
}

export function DocumentArt({ kind }) {
  return <svg viewBox="0 0 320 230" className="document-art" aria-hidden="true" stroke="#352650" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <ellipse cx="164" cy="202" rx="127" ry="13" stroke="none" fill="#513088" opacity=".13"/>
    <g transform="rotate(-10 150 116)">
      <rect x="79" y="29" width="152" height="167" rx="10" fill="#8464db"/>
      <rect x="87" y="22" width="152" height="167" rx="10" fill="#fff8e8"/>
      <rect x="97" y="32" width="132" height="147" rx="4" strokeWidth="1.7" stroke="#bfa3d4" fill="none"/>
      <path d="M125 55h77M116 94h94m-94 15h79m-79 15h43" fill="none"/>
      <path d="M140 69h47" stroke="#8c6add" strokeWidth="6"/>
      <path d="M117 157q22-26 16-5t14-2l6 5 16-3" fill="none" strokeWidth="2"/>
    </g>
    {kind === 'privacy' ? <g>
      <path d="M224 100l45 15v31q0 33-45 56-45-23-45-56v-31z" fill="#8ed9bf"/>
      <path d="M211 145v-11a13 13 0 0 1 26 0v11" fill="none" strokeWidth="5"/>
      <rect x="202" y="143" width="44" height="33" rx="6" fill="#ffcf72"/><path d="M224 156v8" strokeWidth="5"/>
    </g> : kind === 'terms' ? <g transform="translate(263 49) rotate(31) scale(.78)"><Pencil/></g> : <g transform="translate(216 142)">
      <path fill="#ff8860" d="M-21 14l-21 49 23-9 9 16L2 29l15 41 8-16 23 5-24-50Z"/>
      <path fill="#ffc34e" d="M0-40l11 5 13 1 6 11 9 9-2 13 2 13-10 10-5 12-13 1-11 6-12-6-13-1-5-12-10-10 2-13-2-13 10-9 5-11 13-1z"/>
      <circle r="27" fill="#ffdf88"/><path fill="none" strokeWidth="6" d="M-12 0l8 9 17-19"/>
    </g>}
    <g stroke="none"><Star x={49} y={88} size={29}/><Star x={66} y={130} size={15} fill="#e67853"/><Star x={268} y={35} size={18} fill="#9f85ed"/></g>
    <path stroke="var(--art-line)" d="M53 175l-22-9m30-5-8-12m207-68 18-12m-12 26 23-2"/>
  </svg>;
}
