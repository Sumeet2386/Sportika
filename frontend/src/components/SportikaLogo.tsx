import React from 'react';

interface SportikaLogoProps {
  size?: number;
  showText?: boolean;
  textColor?: string;
  horizontal?: boolean;
}

export default function SportikaLogo({
  size = 48,
  showText = true,
  textColor,
  horizontal = false,
}: SportikaLogoProps) {
  const isDarkBg = Boolean(
    textColor &&
    ['white', '#fff', '#ffffff', 'rgba(255,255,255'].some((c) => textColor.toLowerCase().startsWith(c))
  );

  // Maintain crisp proportions for both compact navbar and stacked placements
  const height = horizontal ? Math.max(46, Math.round(size * 1.35)) : Math.max(54, Math.round(size * 1.45));

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        lineHeight: 0,
      }}
    >
      <img
        src="/sportika-logo.png"
        alt={showText ? 'Sportika' : 'Sportika Logo'}
        style={{
          height,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
          filter: isDarkBg ? 'invert(1) contrast(1.1)' : 'contrast(1.05)',
          mixBlendMode: isDarkBg ? 'screen' : 'multiply',
        }}
      />
    </div>
  );
}
