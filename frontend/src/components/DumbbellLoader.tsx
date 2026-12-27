import React from 'react';
import { Dumbbell } from 'lucide-react';

interface DumbbellLoaderProps {
  label?: string;
  fullScreen?: boolean;
  size?: 'sm' | 'md';
}

export const DumbbellLoader: React.FC<DumbbellLoaderProps> = ({
  label,
  fullScreen = false,
  size = 'md',
}) => {
  const iconSize = size === 'sm' ? 22 : 30;
  const ringSize = size === 'sm' ? 46 : 62;

  return (
    <div
      role="status"
      aria-label={label || 'Loading'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: fullScreen ? '24px' : '44px 16px',
        minHeight: fullScreen ? '100vh' : undefined,
        width: '100%',
      }}
    >
      <div
        className="dumbbell-loader-ring"
        style={{ width: ringSize, height: ringSize }}
      >
        <div className="dumbbell-loader-orbit" />
        <Dumbbell
          size={iconSize}
          strokeWidth={2.4}
          className="dumbbell-loader-icon"
        />
      </div>
      {label && (
        <span
          style={{
            fontSize: 13.5,
            fontWeight: 600,
            color: '#9ca0a8',
            letterSpacing: '0.01em',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};
