import React from 'react';

interface CeibaLogoProps {
  className?: string;
  size?: number;
}

export const CeibaLogo: React.FC<CeibaLogoProps> = ({ className = '', size = 40 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 128 128"
    width={size}
    height={size}
    className={className}
    fill="none"
    aria-label="Logo La Ceiba"
  >
    <defs>
      <linearGradient id="ceibaBgLogo" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="50%" stopColor="#059669" />
        <stop offset="100%" stopColor="#064e3b" />
      </linearGradient>
      <linearGradient id="canopyLogo" x1="28" y1="22" x2="100" y2="74" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.78" />
      </linearGradient>
    </defs>
    <rect x="6" y="6" width="116" height="116" rx="30" fill="url(#ceibaBgLogo)" />
    <rect x="7" y="7" width="114" height="114" rx="29" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2" />
    <path
      d="M64 24C48 24 38 31 35 38C25 39 19 46 21 55C23 63 32 68 44 67H84C96 68 105 63 107 55C109 46 103 39 93 38C90 31 80 24 64 24Z"
      fill="url(#canopyLogo)"
    />
    <path d="M58 63C59 75 56 89 45 99C41 102 36 104 31 105" stroke="#ecfdf5" strokeWidth="5.5" strokeLinecap="round" />
    <path d="M70 63C69 75 72 89 83 99C87 102 92 104 97 105" stroke="#ecfdf5" strokeWidth="5.5" strokeLinecap="round" />
    <path
      d="M64 56V96M64 96C61 101 56 104 51 106M64 96C67 101 72 104 77 106"
      stroke="#ffffff"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path
      d="M64 66L46 53M64 64L82 52M64 56L55 44M64 56L73 44"
      stroke="#065f46"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeOpacity="0.75"
    />
  </svg>
);
