import React, { useId } from 'react';

const ink = '#312545';
const paper = '#fff2d7';
const gold = '#efab48';
const roof = 'var(--roof, #7950b0)';
const range = count => Array.from({ length:count }, (_,index) => index);

function Window({ x, y, lit }) {
  return <g transform={'translate(' + x + ' ' + y + ')'} strokeWidth="1.4">
    <path d="M-10 30V4a10 10 0 0 1 20 0v26" fill={ink}/>
    <path d="M-6 28V5a6 6 0 0 1 12 0v23Z" fill={lit ? '#ffd17a' : '#bea6dd'}/>
    <path d="M0-1v30M-7 7H7M-7 17H7"/>
    <path d="M-13 30h26v4h-26z" fill={paper}/>
  </g>;
}

function Wing({ x }) {
  return <g transform={'translate(' + x + ' 0)'}>
    <path d="M0 218h175v136H0z" fill="#f4cf9c"/>
    <path d="M0 219h175v14H0z" fill="#db996f" stroke="none"/>
    <path d="M0 232h175M0 339h175" fill="none" strokeWidth="1.2"/>
    <path fill={roof} d="M-9 219l25-49h153l13 49Z"/>
    {range(6).map(i => <path key={i} opacity=".56" strokeWidth="1" d={'M'+(17+i*28)+' 173l-14 44'}/>)}
    <path d="M-12 219h195v7H-12zM-4 282h180v6H-4zM-4 342h180v12H-4z" fill={paper}/>
    {range(5).map(i => <g key={i}><Window x={18+i*33} y={243} lit={i%3===0}/><Window x={18+i*33} y={301} lit={i%3!==0}/></g>)}
    {[27,99].map(n => <g key={n} transform={'translate('+n+' 175)'}>
      <path d="M0 25V7L14-5 28 7v18Z" fill={paper}/><path d="M-4 8L14-9 32 8" fill="none" strokeWidth="4"/>
      <path d="M9 10h10v15H9Z" fill={ink}/>
    </g>)}
  </g>;
}

function Tree({ x, y, scale=1, color, narrow=false }) {
  return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
    <path d={narrow ? 'M0-182C-13-165-29-89-25-56Q-23-28 0-26Q25-27 23-65Q18-150 0-182Z' :
      'M-10-26Q-55-20-52-61Q-79-78-51-109Q-53-135-29-133Q-24-167 7-160Q33-166 37-138Q64-137 55-97Q78-59 49-53Q47-21 10-26Z'} fill={color}/>
    <path d="M0-120L-2 0H4L1-126M0-59l-17-25M0-88l14-22M2-40l14-24" fill={ink} strokeWidth="2"/>
    {!narrow && <path d="M-42-105q10-4 10-12m7 28q7-6 6-13m43 20q8-5 10-13m-27-31q6-5 8-13m-58 67 7 8M33-49l6-11" fill="none" stroke={paper} strokeWidth="2.1" opacity=".65"/>}
  </g>;
}

function Tower({ timeZone }) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  const clock = new Intl.DateTimeFormat('en-GB',{ timeZone, hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
  const [hour, minute] = clock.format(now).split(':').map(Number);
  return <g>
    <path fill={paper} d="M263 351V154h114v197Z"/>
    <path fill="#e4ae7b" d="M369 168h13v180h-13z"/>
    <path fill={ink} d="M259 144h122v22H259z"/>
    <path d="M320 26v62" strokeWidth="3"/>
    <path d="M321 29q23 12 50 1l-9 13 8 12q-23 9-49-2Z" fill="#ef8563"/>
    <path fill={roof} d="M276 119Q307 95 320 65Q333 95 364 119Z"/>
    <path fill={paper} d="M280 121h80v35h-80z"/>
    {range(7).map(i => <path key={i} transform={'translate('+(286+i*10)+' 129)'} d="M0 17V4a3 3 0 1 1 6 0v13" fill={ink}/>)}
    <path d="M272 117h96v6h-96zM259 150h122v8H259z" fill="#f6be73"/>
    <path d="M248 197l72-53 72 53v7H248z" fill={roof}/>
    <path d="M251 204l69-48 69 48Z" fill={paper}/>
    <circle cx="320" cy="201" r="31" fill={gold}/>
    <circle cx="320" cy="201" r="25" fill={paper}/>
    {range(12).map(i => <path key={i} transform={'rotate('+i*30+' 320 201)'} d="M320 180v3"/>)}
    <path d="M320 201v-13" transform={'rotate('+(hour*30+minute/2)+' 320 201)'} strokeWidth="3.6"/>
    <path d="M320 201v-18" transform={'rotate('+minute*6+' 320 201)'} strokeWidth="2.5"/>
    <circle cx="320" cy="201" r="2.5" fill={ink}/>
    <path d="M277 353v-69a43 43 0 1 1 86 0v69Z" fill="#e9b380"/>
    <path d="M287 353v-69a33 33 0 1 1 66 0v69Z" fill={ink}/>
    <path d="M293 282a27 27 0 1 1 54 0Z" fill="#ffbe55"/>
    {range(5).map(i => <path key={i} d="M320 282v-27" transform={'rotate('+(i-2)*30+' 320 282)'}/>)}
    <path d="M293 288h54v63h-54Z" fill={roof}/>
    <path d="M320 288v63M299 296h15v27h-15zm27 0h15v27h-15z" fill="#ffd487"/>
    <path fill={paper} d="M264 257h15v91h-15zm97 0h15v91h-15zM253 348h134v7H253zM245 355h150v7H245zM237 362h166v8H237z"/>
  </g>;
}

// An original, scalable school illustration. The roof picks up the tenant's palette.
export default function CampusScene({ timeZone, width, height }) {
  const id = useId();
  return <svg width={width} height={height} className={width ? undefined : "campus-art campus-scene"} viewBox="0 0 640 460" aria-hidden="true" fill="none" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
    <defs>
      <linearGradient id={id+'sky'} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#cabbeb"/><stop offset=".8" stopColor="#ffe7c3"/>
      </linearGradient>
      <pattern id={id+'dots'} width="4" height="4" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r=".72" fill={ink} stroke="none"/>
      </pattern>
      <clipPath id={id+'frame'}><path d="M27 324C27 164 159 24 320 24s293 140 293 300q0 78-293 78T27 324Z"/></clipPath>
    </defs>
    <g clipPath={'url(#'+id+'frame)'} stroke="none">
      <path d="M0 0h640v410H0Z" fill={'url(#'+id+'sky)'}/>
      <circle cx="438" cy="136" r="79" fill="#fbb552"/>
      <circle cx="438" cy="136" r="90" stroke={paper} strokeWidth="1"/>
      <path d="M25 161h188q-1-13-25-12q-17-28-44-11q-15-48-64-7q-35-12-55 30ZM455 133h162q-12-23-42-23q-23-43-67-3q-19-3-25 13q-18 0-28 13Z" fill={paper}/>
      <path d="M0 250Q120 100 280 254T650 155V360H0Z" fill="#ab92ca"/>
      <path d="M0 250Q70 205 140 260T355 255T650 196V380H0Z" fill="#776094"/>
      <path d="M0 0h640v410H0Z" fill={'url(#'+id+'dots)'} opacity=".2"/>
    </g>
    <g strokeWidth="2.6">
      <path d="M100 79q14-4 21 8q2-14 21-17M183 68q11-2 18 7q2-11 14-14M211 118q7-2 13 6q0-8 10-11M499 54q11-1 18 9q4-14 18-15"/>
      <path stroke={paper} strokeWidth="1.5" d="M134 177h73m243-30h78m-28 7h57M161 87h25"/>
    </g>
    <path d="M30 339Q302 297 611 340L575 380Q328 442 57 378Z" fill="#9db886"/>
    <Tree x={134} y={334} scale={1.25} narrow color="#45655e"/>
    <Tree x={488} y={325} scale={1.06} narrow color="#507c69"/>
    <Wing x={96}/><Wing x={369}/><Tower timeZone={timeZone}/>
    <path d="M265 370C230 390 314 401 185 431Q309 455 414 431C440 397 330 390 374 370Z" fill="#fad098" stroke="none"/>
    <path d="M253 377q-21 15 14 25M373 393q43 15 23 32M269 390h66m-36 21h52m-129 19h61M95 389h77m305 4h62" opacity=".65" strokeWidth="1.4"/>
    <Tree x={79} y={370} scale={1.12} color="#e99e46"/>
    <Tree x={120} y={381} scale={.85} narrow color="#689580"/>
    <Tree x={559} y={372} scale={1.18} color="#659480"/>
    <Tree x={495} y={377} scale={.86} narrow color="#e4a155"/>
    {[0,1].map(n => <g key={n} transform={n ? 'translate(640 0) scale(-1 1)' : ''}>
      <path d="M15 372q-7-29 30-15q5-17 31-3q21-18 47 8q10-11 24-2q34-9 38 21q-74 13-170-9" fill="#375858"/>
      <path d="M36 360l10 8m53-5q-1 8-9 10m43-2 6-3m-60-13 8 7" stroke="#93bc94" strokeWidth="2"/>
      <path d="M104 395q45-33 70-16q-2-34 64-24q-2 33-35 39q-54 15-99 1" fill="#78a284"/>
      <path d="M188 405q16-31 37-42m-41 41-5-21m16 10 19-4" strokeWidth="2"/>
      <path d="M160 350v-77m-8 4h16l4-23h-24z" fill={gold}/>
      <path d="M147 254l13-11 13 11Z" fill={ink}/>
      {range(5).map(i => <circle key={i} cx={111+i*13} cy={380+(i%2)*7} r="4" fill="#ffd588" strokeWidth="1"/>)}
    </g>)}
  </svg>;
}
