import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { authApi } from '../../services/api/authApi';
import { checkPasswordStrength } from '../../services/crypto/security';
import { useStore } from '../../state/store';
import { CheckCircleIcon, AlertCircleIcon } from '../../components/icons';

export const ResetPasswordPage: React.FC = () => {
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const token = queryParams.get('token') || 'demo_reset_token';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const strength = checkPasswordStrength(newPassword);
    if (strength.score < 75) {
      setErrorMessage('Please choose a password meeting all complexity requirements.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authApi.resetPassword(token, newPassword);
      if (res.success) {
        setIsSuccess(true);
        showToast('Password updated successfully');
      } else {
        setErrorMessage(res.error || 'Failed to reset password. Token may have expired.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <AuthLayout
        title="Password updated"
        subtitle="Your new credentials are active"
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

          <p style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: '24px' }}>
            Your password has been changed successfully. All previous active sessions have been invalidated for security.
          </p>

          <button
            type="button"
            className="btn btn-pri"
            style={{ width: '100%', height: '40px', fontSize: '14px' }}
            onClick={() => navigate('/login')}
          >
            Go to Login
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create new password"
      subtitle="Choose a strong password to secure your account"
    >
      {errorMessage && (
        <div className="auth-alert error" role="alert">
          <AlertCircleIcon size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <PasswordInput
          id="newPassword"
          label="New Password"
          placeholder="Enter new password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoFocus
        />

        <PasswordStrength password={newPassword} />

        <div style={{ marginTop: '16px' }}>
          <PasswordInput
            id="confirmNewPassword"
            label="Confirm New Password"
            placeholder="Repeat new password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className="btn btn-pri"
          style={{ width: '100%', height: '40px', fontSize: '14px', marginTop: '22px' }}
          disabled={isLoading}
        >
          {isLoading ? 'Updating password…' : 'Reset Password'}
        </button>
      </form>

      <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '13px' }}>
        <Link to="/login" className="auth-link">
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};
