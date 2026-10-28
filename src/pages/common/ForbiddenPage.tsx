import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldIcon, BoxIcon } from '../../components/icons';

export const ForbiddenPage: React.FC = () => {
  const { role } = useAuth();
  const navigate = useNavigate();

  const getHomePath = () => {
    if (role === 'SUPER_ADMIN') return '/super-admin/dashboard';
    if (role === 'ADMIN') return '/admin/dashboard';
    return '/projects';
  };

  return (
    <div className="forbidden-screen">
      <div className="forbidden-icon-box">
        <ShieldIcon size={32} />
      </div>

      <h1 style={{ fontFamily: 'Bricolage Grotesque, sans-serif', fontSize: '28px', fontWeight: 600, marginBottom: '8px' }}>
        403 &mdash; Access Restricted
      </h1>

      <p style={{ fontSize: '14px', color: 'var(--ink-2)', maxWidth: '440px', lineHeight: 1.6, marginBottom: '24px' }}>
        You do not have administrative permissions or role authorization to access this page. This event has been logged for security compliance.
      </p>

      <div style={{ display: 'flex', gap: '12px' }}>
        <button
          type="button"
          className="btn btn-sec"
          onClick={() => navigate(-1)}
        >
          Go Back
        </button>

        <Link to={getHomePath()} className="btn btn-pri">
          <BoxIcon size={14} />
          <span>Go to Authorized Dashboard</span>
        </Link>
      </div>
    </div>
  );
};
