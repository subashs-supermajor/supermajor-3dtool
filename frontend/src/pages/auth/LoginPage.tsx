import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../state/store';
import { db } from '../../services/db/database';
import { AlertTriangleIcon, AlertCircleIcon, MailIcon, ArrowRightIcon } from '../../components/icons';
import { triggerGoogleLogin } from '../../services/auth/googleAuth';
import { clearStudioSession, getPostAuthRedirect } from '../../utils/authRedirect';

const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" className="auth-social-icon">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 10.03 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
    />
  </svg>
);

const GitHubIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="auth-social-icon">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

export const LoginPage: React.FC = () => {
  const { login, loginWithGoogle, isLoading } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const queryParams = new URLSearchParams(location.search);
  const returnUrl = queryParams.get('returnUrl');
  const sessionExpired = queryParams.get('expired') === 'true';

  const [isNewUserEmail, setIsNewUserEmail] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsNewUserEmail(false);

    if (!email.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    const existingUser = db.getUserByEmail(trimmedEmail);

    if (!existingUser) {
      setErrorMessage(`No account found for "${trimmedEmail}". If you are new to Super Major, create an account to get started.`);
      setIsNewUserEmail(true);
      return;
    }

    const res = await login(trimmedEmail, password, rememberMe);
    if (res.success) {
      showToast('Welcome back to Super Major');
      clearStudioSession();
      navigate(getPostAuthRedirect(existingUser.roleType, returnUrl), { replace: true });
    } else if (res.requiresMfa && res.mfaUserId) {
      navigate(`/mfa-verify?userId=${res.mfaUserId}`);
    } else {
      setErrorMessage(res.error || 'Authentication failed. Please try again.');
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setIsNewUserEmail(false);
    setIsGoogleLoading(true);
    try {
      showToast('Connecting with Google…');
      const profile = await triggerGoogleLogin();
      const existingUserBefore = profile?.email ? db.getUserByEmail(profile.email.trim().toLowerCase()) : null;
      const isBrandNew = !existingUserBefore;

      const res = await loginWithGoogle(profile);
      if (res.success && res.user) {
        if (isBrandNew || !res.user.jobTitle || res.user.jobTitle === 'Creator') {
          showToast(`Welcome to Super Major! Let's complete your profile.`);
          navigate('/create-account/profile');
          return;
        }

        showToast(`Welcome, ${res.user.firstName || 'Creator'}!`);
        clearStudioSession();
        navigate(getPostAuthRedirect(res.user.roleType, returnUrl), { replace: true });
      } else {
        setErrorMessage(res.error || 'Google authentication failed.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Google sign-in was cancelled or failed.';
      console.warn('[GoogleAuth] error:', err);
      if (msg.includes('popup_closed') || msg.includes('cancel') || msg.includes('closed')) {
        showToast('Google sign-in was cancelled.');
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGitHubLogin = () => {
    setErrorMessage(null);
    showToast('Connecting with GitHub…');
    // For demo/prototype flow, direct to account registration or fast-track creator login
    navigate(`/create-account?social=github`);
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your 3D studio workspace and continue creating amazing experiences."
    >
      {sessionExpired && (
        <div className="auth-alert warning">
          <AlertTriangleIcon size={16} />
          <span>Your session has expired. Please sign in again to continue.</span>
        </div>
      )}

      {errorMessage && (
        <div className="auth-alert error" role="alert" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
            <AlertCircleIcon size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{errorMessage}</span>
          </div>
          {isNewUserEmail && (
            <div style={{ paddingLeft: '24px' }}>
              <Link
                to={`/create-account?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                className="auth-link"
                style={{ fontWeight: 600, fontSize: '12px' }}
              >
                &rarr; Create an account with this email
              </Link>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        {/* Email Address with Left Icon */}
        <div className="auth-form-group">
          <div className="auth-input-wrapper">
            <span className="auth-input-left-icon">
              <MailIcon size={16} />
            </span>
            <input
              id="email"
              type="email"
              className="has-left-icon"
              placeholder="Email address"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Password with Lock Icon and Eye Toggle */}
        <PasswordInput
          id="password"
          placeholder="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          showLockIcon={true}
        />

        {/* Remember me & Forgot password */}
        <div className="auth-row-actions">
          <label className="auth-checkbox">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me</span>
          </label>

          <Link to="/forgot-password" className="auth-forgot-link">
            Forgot password?
          </Link>
        </div>

        {/* Vibrant Gradient Sign In Button */}
        <button
          type="submit"
          className="auth-btn-primary"
          disabled={isLoading}
        >
          <span>{isLoading ? 'Signing in…' : 'Sign in'}</span>
          <ArrowRightIcon size={16} />
        </button>
      </form>

      {/* Hairline Divider */}
      <div className="auth-divider">
        <span>OR CONTINUE WITH</span>
      </div>

      {/* Social SSO Stack */}
      <div className="auth-social-stack">
        <button
          type="button"
          className="btn-social-auth"
          onClick={handleGoogleLogin}
          disabled={isGoogleLoading || isLoading}
          style={{ opacity: isGoogleLoading ? 0.7 : 1, cursor: isGoogleLoading ? 'wait' : 'pointer' }}
        >
          <GoogleIcon />
          <span>{isGoogleLoading ? 'Signing in with Google…' : 'Continue with Google'}</span>
        </button>

        <button
          type="button"
          className="btn-social-auth"
          onClick={handleGitHubLogin}
          disabled={isLoading}
        >
          <GitHubIcon />
          <span>Continue with GitHub</span>
        </button>
      </div>

      {/* Footer Switch Prompt */}
      {db.getSettings().security.allowRegistration && (
        <div className="auth-card-footer">
          <span>Don't have an account?</span>
          <Link to="/create-account" className="auth-coral-link">
            Sign up
          </Link>
        </div>
      )}
    </AuthLayout>
  );
};
