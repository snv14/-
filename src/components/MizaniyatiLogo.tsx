import React from 'react';

interface MizaniyatiLogoProps {
  className?: string;
}

/**
 * Custom vector brand mark inspired by the aqua-teal wallet & growth leaves mockup.
 */
export const MizaniyatiLogo: React.FC<MizaniyatiLogoProps> = ({ className = 'w-14 h-12 sm:w-16 sm:h-14' }) => {
  return (
    <svg
      viewBox="0 0 88 68"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mzWalletBody" x1="8" y1="16" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00C4CC" />
          <stop offset="1" stopColor="#0B8494" />
        </linearGradient>
        <linearGradient id="mzWalletFlap" x1="12" y1="8" x2="48" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2EE5D8" />
          <stop offset="1" stopColor="#0FA6B2" />
        </linearGradient>
        <linearGradient id="mzLeafTop" x1="56" y1="16" x2="80" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="mzLeafBot" x1="52" y1="36" x2="72" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>

      {/* Growth leaves on the left side */}
      <path
        d="M55 43C55 29 66 19 80 18C79 32 70 43 55 43Z"
        fill="url(#mzLeafTop)"
      />
      <path
        d="M55 43C61 36 69 30 75 24"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.5"
      />
      <path
        d="M56 54C56 44 63 36 74 35C73 45 66 54 56 54Z"
        fill="url(#mzLeafBot)"
      />

      {/* Wallet top folded flap */}
      <path
        d="M14 21L41 11C45.2 9.5 49.5 12.6 49.5 17V22H14V21Z"
        fill="url(#mzWalletFlap)"
      />

      {/* Wallet main rounded body */}
      <rect
        x="8"
        y="19"
        width="45"
        height="39"
        rx="10"
        fill="url(#mzWalletBody)"
      />

      {/* Inner subtle stitch / highlight */}
      <rect
        x="12"
        y="23"
        width="37"
        height="31"
        rx="7"
        stroke="#FFFFFF"
        strokeOpacity="0.24"
        strokeWidth="1.5"
      />

      {/* Wallet clasp pill */}
      <rect x="35" y="33" width="21" height="12" rx="6" fill="#0B7D8C" />
      <circle cx="41.5" cy="39" r="3.2" fill="#8BF3EC" />
    </svg>
  );
};
