import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { OTPInput } from '../../components/auth/OTPInput';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../state/store';
import { AlertCircleIcon, BoxIcon } from '../../components/icons';
import { clearStudioSession, getPostAuthRedirect } from '../../utils/authRedirect';

export const MfaVerifyPage: React.FC = () => {
  const { showToast } = useStore();
  const { verifyMfa } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const userId = queryParams.get('userId') || 'usr_super_admin';
  const returnUrl = queryParams.get('returnUrl');

  const [otp, setOtp] = useState('');
  const [useBackup, setUseBackup] = useState(false);
  const [backupCode, setBackupCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleVerify = async (codeValue?: string) => {
    const code = codeValue || (useBackup ? backupCode : otp);
    if (!code) {
      setErrorMessage(useBackup ? 'Please enter a backup recovery code.' : 'Please enter the 6-digit code.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await verifyMfa(userId, code, useBackup);
      if (res.success && res.user) {
        showToast('Two-factor authentication verified');
        clearStudioSession();
        navigate(getPostAuthRedirect(res.user.roleType, returnUrl), { replace: true });
      } else {
        setErrorMessage(res.error || 'Invalid authentication code. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Two-Factor Authentication"
      subtitle={useBackup ? 'Enter an 8-character backup recovery code' : 'Enter the 6-digit security code from your authenticator app'}
    >
      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'var(--purple-bg)',
            color: 'var(--purple)',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 12px',
          }}
        >
          <BoxIcon size={22} />
        </div>
        <div className="hint">
          {useBackup ? 'Use one of the recovery codes you saved when you turned on 2FA' : 'Open your authenticator app and enter the current 6-digit code for Super Major'}
        </div>
      </div>

      {errorMessage && (
        <div className="auth-alert error" role="alert">
          <AlertCircleIcon size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      {useBackup ? (
        <div className="auth-form-group">
          <label>Emergency Backup Code</label>
          <div className="auth-input-wrapper">
            <input
              type="text"
              placeholder="e.g. 8A4F-99B2"
              className="mono"
              value={backupCode}
              onChange={(e) => setBackupCode(e.target.value.toUpperCase())}
              autoFocus
            />
          </div>
        </div>
      ) : (
        <OTPInput
          value={otp}
          onChange={setOtp}
          onComplete={(code) => handleVerify(code)}
        />
      )}

      <button
        type="button"
        className="btn btn-pri"
        style={{ width: '100%', height: '40px', fontSize: '14px', marginTop: '14px' }}
        disabled={isLoading || (!useBackup && otp.length !== 6) || (useBackup && !backupCode)}
        onClick={() => handleVerify()}
      >
        {isLoading ? 'Verifying…' : 'Authenticate'}
      </button>

      <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '12px' }}>
        <button
          type="button"
          className="auth-link"
          onClick={() => {
            setUseBackup(!useBackup);
            setErrorMessage(null);
          }}
        >
          {useBackup ? 'Use Authenticator app instead' : 'Lost device? Use backup code'}
        </button>
      </div>

      <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '12px' }}>
        <Link to="/login" className="auth-link">
          Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};
