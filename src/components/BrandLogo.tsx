import React from 'react';
import { resolveAssetUrl } from '../lib/assets';

interface BrandLogoProps {
  siteName?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  lightText?: boolean;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  siteName = 'FARSAMO REAL ESTATE',
  logoUrl,
  primaryColor = '#0B1D3A',
  accentColor = '#C9A227',
  lightText = false,
  compact = false,
}) => {
  if (logoUrl) {
    return (
      <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
        <img
          src={resolveAssetUrl(logoUrl)}
          alt={siteName}
          referrerPolicy="no-referrer"
          className="h-9 w-9 object-contain rounded-md bg-white/95 p-0.5"
        />
        <span
          className={`font-display font-bold tracking-tight ${
            compact ? 'text-lg' : 'text-xl'
          } ${lightText ? 'text-white' : 'text-[#0B1D3A]'}`}
          style={!lightText ? { color: primaryColor } : undefined}
        >
          {siteName}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="8"
          fill={lightText ? '#10284E' : primaryColor}
          stroke={accentColor}
          strokeWidth="1.5"
        />
        <path
          d="M11 29V16.5L20 10L29 16.5V29"
          stroke={accentColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 29V21.5H24V29"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M9 29H31" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span
        className={`font-display font-bold tracking-tight ${
          compact ? 'text-lg' : 'text-xl'
        } ${lightText ? 'text-white' : 'text-[#0B1D3A]'}`}
        style={!lightText ? { color: primaryColor } : undefined}
      >
        {siteName}
      </span>
    </span>
  );
};
