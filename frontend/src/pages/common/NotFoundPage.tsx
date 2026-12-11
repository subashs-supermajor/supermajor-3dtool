import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BoxIcon } from '../../components/icons';

export const NotFoundPage: React.FC = () => {
  const { role, isAuthenticated } = useAuth();

  const getHomePath = () => {
    if (role === 'SUPER_ADMIN') return '/super-admin/dashboard';
    if (role === 'ADMIN') return '/admin/dashboard';
    return '/projects';
  };

  return (
    <div className="forbidden-screen">
      <div className="forbidden-icon-box" style={{ background: 'var(--sunken)', color: 'var(--ink)' }}>
        <BoxIcon size={32} />
      </div>

      <h1 style={{ fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '28px', fontWeight: 600, marginBottom: '8px' }}>
        404 &mdash; Page Not Found
      </h1>

      <p style={{ fontSize: '14px', color: 'var(--ink-2)', maxWidth: '440px', lineHeight: 1.6, marginBottom: '24px' }}>
        The requested resource or page does not exist or has been moved.
      </p>

      <Link to={getHomePath()} className="btn btn-pri">
        Return to Home
      </Link>
    </div>
  );
};
