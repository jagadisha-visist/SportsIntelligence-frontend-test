
import React from 'react';

// Renders the provided shuttlecock design; size and className allow reuse and animation (e.g., spin)
const ShuttlecockSpinner = ({ className = '', size = 38 }) => {
  const s = size;
  return (
    <svg
      className={className}
      width={s}
      height={s}
      viewBox="0 0 100 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Feathers - 5 segments fanning out */}
      <path d="M50 10 L30 20 L15 40 L45 80 Z" fill="#1db954" />
      <path d="M50 10 L40 17 L40 40 L50 80 Z" fill="#1db954" />
      <path d="M50 10 L50 15 L50 40 L50 80 Z" fill="#1db954" />
      <path d="M50 10 L60 17 L60 40 L50 80 Z" fill="#1db954" />
      <path d="M50 10 L70 20 L85 40 L55 80 Z" fill="#1db954" />

      {/* White separator lines between feathers */}
      <line x1="40" y1="15" x2="47" y2="75" stroke="#fff" strokeWidth="2" />
      <line x1="50" y1="12" x2="50" y2="75" stroke="#fff" strokeWidth="2" />
      <line x1="60" y1="15" x2="53" y2="75" stroke="#fff" strokeWidth="2" />

      {/* Binding rings */}
      <rect x="40" y="80" width="20" height="4" rx="2" fill="#1db954" />
      <rect x="39" y="87" width="22" height="4" rx="2" fill="#1db954" />
      <rect x="38" y="94" width="24" height="4" rx="2" fill="#1db954" />

      {/* Cork base */}
      <ellipse cx="50" cy="106" rx="13" ry="8" fill="#1db954" />
    </svg>
  );
};

export default ShuttlecockSpinner;
