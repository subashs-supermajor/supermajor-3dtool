import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { OTPInput } from '../../components/auth/OTPInput';
import { authApi } from '../../services/api/authApi';
import { useStore } from '../../state/store';
import { CheckCircleIcon, AlertCircleIcon, BoxIcon } from '../../components/icons';

export const VerifyEmailPage: React.FC = () => {
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const emailParam = queryParams.get('email') || 'your-email@company.com';

  const [email, setEmail] = useState(emailParam);
  const [otp, setOtp] = useState('');
  const [countdown, setCountdown] = useState(45);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleVerify = async (codeToVerify?: string) => {
    const code = codeToVerify || otp;
    if (code.length !== 6) {
      setErrorMessage('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const res = await authApi.verifyEmail(email, code);
      if (res.success) {
        setIsVerified(true);
        showToast('Email verified successfully!');
      } else {
        setErrorMessage(res.error || 'Invalid or expired code. Please try again.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    setErrorMessage(null);
    const res = await authApi.resendVerification(email);
    showToast(res.message);
    setCountdown(45);
  };

  if (isVerified) {
    return (
      <AuthLayout
        title="Email verified!"
        subtitle="Your account is now active and ready to use"
      >
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'var(--green-bg)',
              color: 'var(--green)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 16px',
            }}
          >
            <CheckCircleIcon size={28} />
          </div>

          <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
            Verification Complete
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: '24px' }}>
            Thank you for verifying <b>{email}</b>. You can now sign in and start creating with Super Major.
          </p>

          <button
            className="btn btn-pri"
            style={{ width: '100%', height: '40px', fontSize: '14px' }}
            onClick={() => navigate('/login')}
          >
            Continue to Login
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Check your email"
      subtitle="We sent a 6-digit verification code to confirm your address"
    >
      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'var(--accent-bg)',
            color: 'var(--accent)',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 12px',
          }}
        >
          <BoxIcon size={22} />
        </div>
        <div style={{ fontSize: '13px', color: 'var(--ink-2)' }}>
          Sent to: <b style={{ color: 'var(--ink)' }}>{email}</b>
        </div>
        <div className="hint" style={{ marginTop: '4px' }}>
          Tip: Test code is <code className="mono">123456</code>
        </div>
      </div>

      {errorMessage && (
        <div className="auth-alert error" role="alert">
          <AlertCircleIcon size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      <OTPInput
        value={otp}
        onChange={setOtp}
        onComplete={(code) => handleVerify(code)}
      />

      <button
        type="button"
        className="btn btn-pri"
        style={{ width: '100%', height: '40px', fontSize: '14px', marginTop: '10px' }}
        disabled={otp.length !== 6 || isVerifying}
        onClick={() => handleVerify()}
      >
        {isVerifying ? 'Verifying…' : 'Verify Email'}
      </button>

      <div style={{ textAlign: 'center', marginTop: '24px', fontSize: '12px', color: 'var(--ink-3)' }}>
        Did not receive the code?{' '}
        {countdown > 0 ? (
          <span>Resend code in {countdown}s</span>
        ) : (
          <button type="button" className="auth-link" onClick={handleResend}>
            Resend verification code
          </button>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '12px' }}>
        <Link to="/login" className="auth-link">
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};
