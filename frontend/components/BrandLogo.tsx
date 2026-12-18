import React from "react";

export function CareBridgeLogoMark({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="CareBridge Logo"
    >
      {/* Heart outline */}
      <path
        d="M32 55C32 55 8 40.5 8 22.5C8 14.5 14.2 8.5 21.8 8.5C26.4 8.5 30.1 10.9 32 14.3C33.9 10.9 37.6 8.5 42.2 8.5C49.8 8.5 56 14.5 56 22.5C56 40.5 32 55 32 55Z"
        stroke="#1553B8"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="#EFF6FF"
      />
      {/* Bridge arch inside heart (clinical teal continuity cue) */}
      <path
        d="M15 33C20.5 24 43.5 24 49 33"
        stroke="#0D9488"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {/* Bridge deck */}
      <path
        d="M14 34H50"
        stroke="#1553B8"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Bridge vertical cables */}
      <path d="M23 27V34M32 25.5V34M41 27V34" stroke="#0D9488" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function KolkataHeroIllustration() {
  return (
    <svg
      viewBox="0 0 420 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-36 object-cover"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E6F4F4" stopOpacity="0" />
          <stop offset="100%" stopColor="#CDE5F8" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EA6D8" />
          <stop offset="100%" stopColor="#2B72B8" />
        </linearGradient>
      </defs>
      <rect width="420" height="140" fill="url(#skyGrad)" />

      {/* Distant cityscape */}
      <rect x="135" y="75" width="18" height="35" fill="#B6D3EE" />
      <rect x="158" y="68" width="22" height="42" fill="#A3C7EA" />
      <rect x="184" y="80" width="16" height="30" fill="#B6D3EE" />

      {/* Howrah Bridge (left) */}
      <g stroke="#1E60A8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-10 105 L45 48 L80 48 L145 105" fill="none" />
        <path d="M45 48 L45 105 M80 48 L80 105" />
        <path d="M45 48 L80 105 M80 48 L45 105" strokeWidth="1.4" />
        <path d="M15 80 L15 105 M30 64 L30 105 M100 66 L100 105 M120 83 L120 105" strokeWidth="1.3" />
        <line x1="-10" y1="105" x2="165" y2="105" strokeWidth="3" />
      </g>

      {/* Victoria Memorial (right) */}
      <g fill="#EEF6FC" stroke="#3C7DC4" strokeWidth="1.5">
        <rect x="260" y="86" width="120" height="24" rx="2" />
        <rect x="285" y="70" width="70" height="18" />
        <path d="M300 70 C300 44, 340 44, 340 70 Z" />
        <line x1="320" y1="44" x2="320" y2="33" stroke="#1E60A8" strokeWidth="2" />
        <path d="M268 86 L268 72 L278 72 L278 86" />
        <path d="M362 86 L362 72 L372 72 L372 86" />
        <rect x="308" y="92" width="24" height="18" fill="#B8D7F4" />
      </g>

      {/* River Hooghly */}
      <rect x="0" y="110" width="420" height="30" fill="url(#waterGrad)" />
      <path d="M25 120 H85 M120 126 H195 M255 119 H330 M355 128 H400" stroke="#E0F2FE" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}
