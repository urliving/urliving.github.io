import React from 'react';

interface LivingLogoProps {
  size?: 'sm' | 'md';
}

export const LivingLogo: React.FC<LivingLogoProps> = ({ size = 'md' }) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const pixelSize = size === 'sm' ? 28 : 32;
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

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
        {/* Architectural tower silhouette */}
        <path
          d="M11 26V11.5L18 7L25 11.5V26"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Clean architectural window axis */}
        <path
          d="M15.5 14.5H20.5M15.5 19H20.5"
          stroke="#0F766E"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* 360-degree panoramic orbital horizon arc */}
        <path
          d="M5.5 22.5C3.5 24.4 4.8 27.8 18 27.8C31.2 27.8 32.5 24.4 30.5 22.5"
          stroke="#0F766E"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="29.5" cy="21.5" r="2" fill="#14B8A6" />
      </svg>
      <span className={`${textSize} font-bold font-display tracking-tight text-slate-900`}>
        living<span className="text-teal-700">.com</span>
      </span>
    </span>
  );
};
