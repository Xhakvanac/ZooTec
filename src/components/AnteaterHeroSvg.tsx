import React from 'react';

export const AnteaterHeroSvg: React.FC<{ size?: number }> = ({ size = 96 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 140 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Ilustración amigable de un Oso Hormiguero Gigante"
    style={{ flexShrink: 0 }}
  >
    {/* Ground shadow */}
    <ellipse cx="74" cy="103" rx="52" ry="9" fill="#bbf7d0" />
    {/* Bushy fan tail */}
    <path
      d="M95 66 C115 44, 134 55, 132 76 C130 92, 110 96, 92 84 Z"
      fill="#4b3621"
    />
    <path
      d="M104 68 C118 58, 126 65, 124 76"
      stroke="#78563a"
      strokeWidth="3"
      strokeLinecap="round"
    />
    {/* Back legs */}
    <rect x="82" y="79" width="12" height="22" rx="6" fill="#3f2d1c" />
    <rect x="52" y="80" width="13" height="22" rx="6" fill="#f3f4f6" stroke="#374151" strokeWidth="2" />
    {/* Claws on front paw */}
    <path d="M51 98 L47 102 M55 99 L52 103" stroke="#1f2937" strokeWidth="2.5" strokeLinecap="round" />
    {/* Body */}
    <ellipse cx="74" cy="70" rx="28" ry="19" fill="#6d4c3d" />
    {/* Classic Giant Anteater black & white shoulder stripe */}
    <path d="M54 56 L77 83 L66 87 L47 64 Z" fill="#1f2937" />
    <path d="M55 54 L79 81" stroke="#fefce8" strokeWidth="3.2" strokeLinecap="round" />
    {/* Long tubular snout */}
    <path d="M50 61 Q26 65 13 76 Q17 82 48 74 Z" fill="#78563a" />
    {/* Pink sticky tongue catching ants */}
    <path
      d="M14 78 Q5 83 8 89 Q11 93 17 90"
      stroke="#ec4899"
      strokeWidth="3.5"
      strokeLinecap="round"
      fill="none"
    />
    {/* Tiny happy ants */}
    <circle cx="19" cy="95" r="2" fill="#92400e" />
    <circle cx="24" cy="94" r="1.5" fill="#92400e" />
    <circle cx="31" cy="97" r="2" fill="#92400e" />
    {/* Ear & cute eye */}
    <ellipse cx="52" cy="54" rx="5" ry="6" fill="#5c4033" />
    <ellipse cx="52" cy="54" rx="2.5" ry="3.5" fill="#fbcfe8" />
    <circle cx="40" cy="65" r="3" fill="#111827" />
    <circle cx="39" cy="64" r="1" fill="#ffffff" />
    {/* Rosy cheek */}
    <circle cx="44" cy="69" r="3" fill="#fda4af" opacity="0.6" />
    {/* Little sparkles */}
    <path d="M24 34 L26 39 L31 41 L26 43 L24 48 L22 43 L17 41 L22 39 Z" fill="#f59e0b" />
    <circle cx="110" cy="36" r="3" fill="#38bdf8" />
  </svg>
);
