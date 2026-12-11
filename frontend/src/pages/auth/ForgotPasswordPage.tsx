import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { authApi } from '../../services/api/authApi';
import { CheckCircleIcon, AlertCircleIcon } from '../../components/icons';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [demoToken, setDemoToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await authApi.forgotPassword(email);
      setIsSubmitted(true);
      if (res.demoToken) {
        setDemoToken(res.demoToken);
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (isSubmitted) {
    return (
      <AuthLayout
        title="Check your inbox"
        subtitle="Password reset instructions sent"
      >
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'var(--green-bg)',
              color: 'var(--green)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 16px',
            }}
          >
            <CheckCircleIcon size={24} />
          </div>

          <div style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: '20px' }}>
            If an account exists for <b>{email}</b>, you will receive an email with instructions to reset your password shortly.
          </div>

          {demoToken && (
            <div className="note b" style={{ textAlign: 'left', marginBottom: '20px' }}>
              <div style={{ fontWeight: 600, marginBottom: '4px' }}>⚡ Demo Shortcut:</div>
              <div style={{ fontSize: '11px', marginBottom: '8px' }}>Click below to simulate opening the email reset link:</div>
              <button
                type="button"
                className="btn btn-sec"
                style={{ width: '100%', fontSize: '12px' }}
                onClick={() => navigate(`/reset-password?token=${demoToken}`)}
              >
                Proceed to Reset Password
              </button>
            </div>
          )}

          <Link to="/login" className="btn btn-pri" style={{ width: '100%', height: '38px', fontSize: '13px' }}>
            Return to Login
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email to receive recovery instructions"
    >
      {errorMessage && (
        <div className="auth-alert error" role="alert">
          <AlertCircleIcon size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="auth-form-group">
          <label htmlFor="fpEmail">Work Email Address</label>
          <div className="auth-input-wrapper">
            <input
              id="fpEmail"
              type="email"
              placeholder="name@company.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-pri"
          style={{ width: '100%', height: '40px', fontSize: '14px', marginTop: '16px' }}
          disabled={isLoading}
        >
          {isLoading ? 'Sending instructions…' : 'Send Reset Link'}
        </button>
      </form>

      <div style={{ textAlign: 'center', marginTop: '24px', fontSize: '13px' }}>
        Remember your password?{' '}
        <Link to="/login" className="auth-link">
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};
