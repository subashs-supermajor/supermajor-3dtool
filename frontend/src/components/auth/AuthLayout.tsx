import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';

interface AuthLayoutProps {
  title: string;
  titleHighlight?: string;
  subtitle: string;
  heroHeadline?: string;
  heroText?: string;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  title,
  titleHighlight,
  subtitle,
  children,
}) => {
  const [timeStr, setTimeStr] = useState(() => {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  });

  useEffect(() => {
    const updateTime = () => {
      setTimeStr(
        new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date())
      );
    };
    const timer = setInterval(updateTime, 10000);
    return () => clearInterval(timer);
  }, []);

  // Compute two-tone title if titleHighlight is not explicitly provided
  let mainTitle = title;
  let highlightWord = titleHighlight;

  if (!highlightWord && title.includes(' ')) {
    const lastSpaceIdx = title.lastIndexOf(' ');
    mainTitle = title.substring(0, lastSpaceIdx);
    highlightWord = title.substring(lastSpaceIdx + 1);
  }

  return (
    <div className="auth-viewport">
      {/* Top Header */}
      <header className="auth-top-header">
        <Link to="/" className="auth-logo-link">
          <img
            src="/Super Major White.webp"
            alt="SuperMajor"
            style={{ height: '24px', width: 'auto', display: 'block' }}
          />
        </Link>
        <div className="auth-meta-track">
          <span>3D</span>
          <span className="auth-meta-sep">&bull;</span>
          <span>AR</span>
          <span className="auth-meta-sep">&bull;</span>
          <span>WebXR</span>
          <span className="auth-meta-dash" />
        </div>
      </header>

      {/* Main Content Body */}
      <main className="auth-center-area">
        <div className="auth-content-col">
          <div className="auth-heading-area">
            <div className="auth-accent-pillar" />
            <h1 className="auth-hero-title">
              {mainTitle}{' '}
              {highlightWord && (
                <span className="auth-hero-highlight">{highlightWord}</span>
              )}
            </h1>
            <p className="auth-hero-desc">{subtitle}</p>
          </div>

          <div className="auth-glass-panel">
            {children}
          </div>
        </div>
      </main>

      {/* Bottom Status Footer */}
      <footer className="auth-bottom-footer">
        <div className="auth-footer-tagline">
          <span>Build</span>
          <span className="auth-meta-sep">&bull;</span>
          <span>Visualize</span>
          <span className="auth-meta-sep">&bull;</span>
          <span>Experience</span>
          <span className="auth-meta-dash" />
        </div>
        <div className="auth-footer-status">
          <MapPin size={14} className="auth-status-pin" />
          <span>Chennai, India</span>
          <span className="auth-meta-sep">&bull;</span>
          <span>Local time {timeStr}</span>
        </div>
      </footer>
    </div>
  );
};

