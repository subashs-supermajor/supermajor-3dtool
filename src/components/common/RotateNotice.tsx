import React from 'react';

export const RotateNotice: React.FC = () => {
  return (
    <div className="rotate">
      <div>
        <svg
          width="38"
          height="38"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#5A5A56"
          strokeWidth="1.4"
          strokeLinecap="round"
          style={{ margin: '0 auto 16px' }}
        >
          <rect x="2" y="7" width="20" height="10" rx="2" />
          <path d="M12 2v3M12 19v3" />
        </svg>
        <h2>Rotate to landscape</h2>
        <p>Super Major needs a wider screen. Turn your tablet, or open this on a laptop.</p>
      </div>
    </div>
  );
};
