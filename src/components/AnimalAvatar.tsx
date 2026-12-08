import React, { useState } from 'react';

interface Props {
  imageUrl?: string;
  label: string;
  fallbackEmoji?: string;
  size?: number;
  rounded?: 'card' | 'circle';
  borderColor?: string;
  blur?: boolean;
}

export const AnimalAvatar: React.FC<Props> = ({
  imageUrl,
  label,
  fallbackEmoji = '🐾',
  size = 54,
  rounded = 'card',
  borderColor = '#bbf7d0',
  blur = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const radius = rounded === 'circle' ? '50%' : Math.max(12, Math.round(size * 0.28));

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        border: `2.5px solid ${borderColor}`,
        background: 'linear-gradient(135deg, #dcfce7, #fef3c7)',
        overflow: 'hidden',
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        position: 'relative',
      }}
      aria-label={label}
    >
      {imageUrl && !imgError ? (
        <img
          src={imageUrl}
          alt={label}
          onError={() => setImgError(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            filter: blur ? 'brightness(0.18) contrast(1.4) blur(3px)' : undefined,
            transition: 'filter 0.35s ease',
          }}
        />
      ) : (
        <span style={{ fontSize: Math.round(size * 0.52), lineHeight: 1 }}>{fallbackEmoji}</span>
      )}
    </div>
  );
};
