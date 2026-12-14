import React from 'react';

interface WeLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** WE Branding (2023): Solid purple circle with bold white lowercase "we" */
export const WeLogo: React.FC<WeLogoProps> = ({ size = 'md', className = '' }) => {
  const dims =
    size === 'sm' ? 'w-9 h-9 text-base' : size === 'lg' ? 'w-14 h-14 text-2xl' : 'w-11 h-11 text-xl';
  return (
    <div
      className={`rounded-full bg-[#5C2D91] text-white flex items-center justify-center font-extrabold shadow-md select-none flex-shrink-0 we-brand-mark ${dims} ${className}`}
    >
      we
    </div>
  );
};
