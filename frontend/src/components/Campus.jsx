import React, { useId } from 'react';

// A scalable campus panorama shared by the welcome page, sign-in and dashboard.
export default function Campus() {
  const id = useId().replace(/:/g, '');
  const fill = name => `url(#${id}-${name})`;
  return <svg className="campus-art" viewBox="0 0 820 510" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <defs>
      {[
        ['roof','#4b86fc','#1d4fc4'], ['glass','#1d49a4','#73baff'], ['wall','#fff','#d4e8ff'],
        ['tree','#4591f2','#1654c5'], ['near','#245cd6','#092e83'], ['lawn','#76c6e8','#3885eb'],
        ['pine','#32b5b4','#0879a0'], ['sun','#ffcc72','#ffecc4']
      ].map(([key,a,b]) => <linearGradient key={key} id={id+'-'+key} x2=".2" y2="1">
        <stop stopColor={a}/><stop offset="1" stopColor={b}/>
      </linearGradient>)}
      <g id={id+'-window'}>
        <path fill="#fff" d="M-3-3h29v42H-3z"/><path fill={fill('glass')} d="M0 0h23v36H0z"/>
        <path stroke="#dbeeff" strokeWidth="2" d="M11 0v36M0 11h23"/><path fill="#a1c4f4" d="M-4 38h31v4H-4z"/>
      </g>
      <g id={id+'-wing'}>
        <path fill={fill('wall')} d="M0 0h209v161H0z"/>
        <path fill="#94b8ed" d="M209 0l38-5v158l-38 8z"/>
        <path fill={fill('roof')} d="M-10 0l32-39h165l31 39z"/>
        <path fill="#1646ac" d="M187-39l45 2 23 29-37 8z"/>
        <path fill="#98b9ef" d="M0 0h209v9H0zM0 71h209v4H0zM0 140h209v21H0z"/>
        {[14,54,94,134,174].map(x => <g key={x}><use href={'#'+id+'-window'} x={x} y="20"/><use href={'#'+id+'-window'} x={x} y="87"/></g>)}
        <path fill="#356fcd" d="M219 17l16-3v39l-16 3zM219 84l16-3v39l-16 3z"/>
      </g>
      <g id={id+'-oak'}>
        <path fill="currentColor" d="M0-28c-43 5-53-36-33-56-6-20 7-43 24-44 15-35 53-8 48 22 26 26 14 80-39 78"/>
        <path fill="#fff" opacity=".14" d="M-33-84c-6-20 7-43 24-44 12-29 43-17 48 22-39-28-34 43-81 53q-4-16 9-31"/>
        <path fill="none" stroke="#12377d" strokeWidth="4" strokeLinecap="round" d="M0 0v-97m0 51-21-22m21 6 23-23"/>
      </g>
      <path id={id+'-cloud'} fill="white" d="M0 0q6-18 36-16c14-41 62-42 76-14 25-7 37 7 43 18q30-2 40 12z"/>
    </defs>
    <circle cx="658" cy="139" r="89" fill="#fff" opacity=".38"/><circle cx="658" cy="139" r="71" fill={fill('sun')}/>
    <g opacity=".9"><use href={'#'+id+'-cloud'} transform="translate(112 167) scale(.85)"/><use href={'#'+id+'-cloud'} transform="translate(562 191) scale(1.2)"/><use href={'#'+id+'-cloud'} transform="translate(227 82) scale(.38)"/></g>
    <path fill="none" stroke="#3875c3" strokeWidth="3.2" strokeLinecap="round" d="M281 125q11-3 17 6 2-10 15-13m-55-13q8-2 13 5 2-7 10-9m250-27q8-2 13 6 1-8 12-11m-42 27q7-2 10 5 2-8 10-8"/>
    <path fill="#c0e2ff" d="M25 388Q123 212 211 253L380 336Q490 186 610 248T820 180V428H25z"/>
    <path fill="#93cbfc" d="M40 381Q190 260 336 323T598 295Q745 201 820 258V431H40z"/>
    {Array.from({length:28},(_,i) => <path key={i} d={`M${70+i*28} 386l22 -${62+(i*17)%68} 29 135z`} fill="#6aadf2" opacity=".8"/>)}
    <path d="M12 416Q300 349 820 377v114H84z" fill={fill('lawn')}/>
    <use href={'#'+id+'-wing'} transform="translate(385 222) scale(-1 1)"/>
    <use href={'#'+id+'-wing'} x="500" y="222"/>
    <path fill="#94b8ed" d="M292 220h70v162h-70zM523 220h67v162h-67z"/>
    <path fill={fill('wall')} d="M319 199h245v188H319z"/>
    <path fill={fill('roof')} d="M297 202l46-57h202l39 57z"/>
    <path fill="#1d47ad" d="M442 146h100l42 56H442z"/>
    <path stroke="#194fac" strokeWidth="3" d="M442 84V14"/>
    <path fill="#ff7854" d="M443 17c14-9 29 11 47 0l-7 14 7 11c-20 10-31-10-47 0z"/>
    <path fill={fill('wall')} d="M396 108h92v83h-92z"/><path fill="#98c4f1" d="M488 108h15v74h-15z"/>
    <path fill={fill('roof')} d="M381 109l61-55 62 55z"/><path fill="#143fa2" d="M442 54l74 51-12 4zM381 109h123v6H381z"/>
    <circle cx="442" cy="143" r="23" fill="white" stroke="#346cd3" strokeWidth="5"/>
    <path stroke="#16418e" strokeWidth="3.5" strokeLinecap="round" fill="none" d="M442 127v16l12 6"/>
    {[336,526].map(x => <g key={x}>{[216,267,318].map(y => <use key={y} href={'#'+id+'-window'} x={x} y={y}/>)}</g>)}
    <path d="M377 240h130v146H377z" fill="#86b0ec"/>
    <path d="M413 385v-65a29 29 0 0 1 58 0v65z" fill="#194798"/>
    <path fill={fill('glass')} d="M418 376v-55a24 24 0 0 1 48 0v55z"/>
    <path stroke="#f2f7ff" strokeWidth="3" d="M442 298v78m-25-54h50"/>
    {[375,396,474,495].map(x => <g key={x} transform={`translate(${x} 251)`}><path d="M0 0h15v126H0z" fill="white"/><path d="M11 0h5v126h-5z" fill="#cdf"/><path fill="#eaf4ff" d="M-3 0h21v10H-3zM-3 117h21v9H-3z"/></g>)}
    <path d="M351 243l91-62 92 62z" stroke="#1949b2" strokeWidth="10" fill="#fff"/>
    <path d="M388 232l54-37 55 37z" fill="#bfdcff"/>
    <path d="M357 242h170v11H357zM370 376h144v11H370zM356 390h172v7H356z" fill="#fff"/>
    <path fill="#a4c7f8" d="M357 251h170v5H357zM363 384h158v6H363zM352 396h180v6H352z"/>
    <path fill="#dfefff" d="M392 402h99l121 108H235z"/>
    <path d="M0 433Q155 375 398 407L245 510H0zM487 404Q620 366 820 395V510H600z" fill={fill('lawn')}/>
    {[[115,408,.83,'#2870d4'],[166,404,.72,'#2aa9b0'],[254,407,.45,'#3187dd'],[692,394,.9,'#217ecc'],[756,415,1.3,'#2171d0'],[628,399,.61,'#27a5b2']].map(([x,y,s,c])=>
      <use key={x} href={'#'+id+'-oak'} transform={`translate(${x} ${y}) scale(${s})`} color={c}/>)}
    <path d="M0 441q40-74 97-47 27-4 43 21 41-26 83 15 35-13 69 14L0 510ZM820 391q-23-17-51 19-57-37-111 3-37-12-62 23l224 51Z" fill={fill('tree')}/>
    <path d="M0 418Q42 385 88 437Q167 404 227 469L0 510ZM820 330Q762 324 750 409Q698 391 676 449L820 484Z" fill={fill('near')}/>
    <path d="M0 455q121-48 210 10 70-25 145 45H0zM820 406q-80-23-121 35-83-14-154 69h275z" fill={fill('pine')}/>
    <path d="M0 425q9 0 47 31-10-44 16-68 24 37 12 75 35-36 73-23l-35 30q106-31 167 40H0ZM820 377q-11-3-42 58-3-40-28-57-16 39 2 67-49-25-80-6l51 27q-76-15-124 44h221z" fill={fill('near')}/>
  </svg>;
}
