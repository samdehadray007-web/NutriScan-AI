import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <img
      src="/app-icon.png"
      alt="NutriScan AI"
      width={size}
      height={size}
      decoding="async"
      className={`object-cover select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
};
