import React, { useId } from 'react';
import CampusScene from './CampusScene';

// The campus clock and illustration stay live inside the curved glass.
export default function CampusGlobe() {
  const id = useId();
  const paint = name => 'url(#' + id + name + ')';
  return <svg className="campus-globe" viewBox="0 0 560 500" aria-hidden="true">
    <defs>
      <linearGradient id={id+'sky'} x2=".27" y2="1">
        <stop stopColor="#b6b4fb" stopOpacity=".46"/>
        <stop offset=".58" stopColor="#ffe4d2" stopOpacity=".46"/>
        <stop offset="1" stopColor="#a49eea" stopOpacity=".65"/>
      </linearGradient>
      <radialGradient id={id+'glass'} cx=".51" cy=".46" r=".55">
        <stop offset=".62" stopColor="#fff" stopOpacity="0"/>
        <stop offset=".78" stopColor="#9073ed" stopOpacity=".13"/>
        <stop offset=".87" stopColor="#6858c7" stopOpacity=".33"/>
        <stop offset=".93" stopColor="#bdedff" stopOpacity=".56"/>
        <stop offset=".975" stopColor="#fff" stopOpacity=".82"/>
        <stop offset="1" stopColor="#b3a6e7" stopOpacity=".6"/>
      </radialGradient>
      <linearGradient id={id+'shine'} x1=".25" y1="0" x2=".62" y2=".68">
        <stop stopColor="#fff" stopOpacity=".98"/><stop offset="1" stopColor="#fff" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={id+'edge'} x2="1" y2=".54">
        <stop stopColor="#fff"/><stop offset=".33" stopColor="#9388dc"/>
        <stop offset=".54" stopColor="#fff5e6"/><stop offset=".73" stopColor="#eee8ff"/>
        <stop offset="1" stopColor="#7865c3"/>
      </linearGradient>
      <linearGradient id={id+'stand'}>
        {['#40376f','#a6a0ec','#f6f0ff','#9485d8','#514285','#392758','#7161b1','#dfccf6','#584785'].map((color,i) =>
          <stop key={i} offset={i/8} stopColor={color}/>)}
      </linearGradient>
      <radialGradient id={id+'shadow'}>
        <stop stopColor="#4a2d82" stopOpacity=".5"/><stop offset="1" stopColor="#664994" stopOpacity="0"/>
      </radialGradient>
      <clipPath id={id+'lens'}><circle cx="280" cy="232" r="218"/></clipPath>
    </defs>
    <ellipse cx="280" cy="458" rx="255" ry="40" fill={paint('shadow')}/>
    <ellipse cx="280" cy="435" rx="126" ry="19" fill="#483375"/>
    <g clipPath={paint('lens')}>
      <circle cx="280" cy="232" r="218" fill={paint('sky')}/>
      <path d="M0 360H560V455H0Z" fill="#afa9d7"/>
      <g transform="translate(18 61) scale(.819)"><CampusScene width={640} height={460}/></g>
      <circle cx="280" cy="232" r="218" fill={paint('glass')}/>
      <path d="M81 239C78 119 188 12 308 32Q133 113 81 239Z" fill={paint('shine')} opacity=".8"/>
      <path d="M104 163Q166 42 276 38Q159 66 104 163M469 148Q492 208 476 270Q479 210 469 148" fill="white" opacity=".91"/>
      <path d="M322 38Q401 51 455 137L424 161Q385 74 322 38" fill={paint('shine')} opacity=".76"/>
      <path d="M462 280Q437 385 334 408Q457 400 462 280" fill="#fff" opacity=".53"/>
      <ellipse cx="157" cy="91" rx="33" ry="7" transform="rotate(-39 157 91)" fill="white" opacity=".8"/>
    </g>
    <circle cx="280" cy="232" r="218" stroke={paint('edge')} strokeWidth="3" fill="none"/>
    <circle cx="280" cy="232" r="215" stroke="white" strokeOpacity=".73" strokeWidth="2" fill="none"/>
    <path d="M155 421Q280 447 405 421L431 447C440 471 120 471 129 447Z" fill={paint('stand')} stroke="#61518d"/>
    <path d="M150 426Q280 452 410 426M130 446C155 465 405 465 430 446" fill="none" stroke={paint('edge')} strokeWidth="4"/>
    <path d="M140 438Q280 467 420 438" fill="none" stroke="#322251" strokeOpacity=".47"/>
  </svg>;
}
