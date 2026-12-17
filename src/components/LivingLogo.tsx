import React from 'react';

interface LivingLogoProps {
  size?: 'sm' | 'md';
}

export const LivingLogo: React.FC<LivingLogoProps> = ({ size = 'md' }) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-9 h-9';
  const pixelSize = size === 'sm' ? 28 : 36;
  const textSize = size === 'sm' ? 'text-lg' : 'text-2xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={pixelSize}
        height={pixelSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="3"
          y="3"
          width="30"
          height="30"
          rx="8"
          fill="#FAF8F5"
          stroke="#D6D3D1"
          strokeWidth="1.5"
        />
        {/* Architectural stepped skyline monolith */}
        <path
          d="M11 26.5V12.5L18 8L25 12.5V26.5"
          stroke="#1C1917"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Precision floor-plate crossbeams */}
        <path
          d="M15 15H21M15 19.5H21"
          stroke="#065F46"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Brass architectural orbit arc */}
        <path
          d="M6.5 23.5C5.2 25.5 7 28 18 28C29 28 30.8 25.5 29.5 23.5"
          stroke="#B45309"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="28.5" cy="22" r="2" fill="#065F46" />
      </svg>
      <span className={`${textSize} font-bold font-display tracking-tight text-stone-950`}>
        living<span className="text-emerald-800">.com</span>
      </span>
    </span>
  );
};
