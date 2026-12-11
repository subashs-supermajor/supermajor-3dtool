import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../state/store';
import { db } from '../../services/db/database';
import { User, Session } from '../../types/auth';
import { triggerGoogleLogin } from '../../services/auth/googleAuth';
import { clearStudioSession, getRoleHome } from '../../utils/authRedirect';
import { AlertCircleIcon, MailIcon, ArrowRightIcon } from '../../components/icons';
import { Check } from 'lucide-react';
import '../../styles/signup-journey.css';

const WORK_TYPES = [
  'Product Design',
  'Web Design',
  'Software Development',
  'Engineering (CAD)',
  'Marketing',
  'Project Management',
  'Leadership',
  'Research',
  'Educator',
  'Student',
  'Other',
];

const SIGNUP_STORAGE_KEY = 'supermajor_signup_journey_state';

// Extract first and last name automatically from email address
function parseNameFromEmail(email?: string): { firstName: string; lastName: string } {
  if (!email || !email.includes('@')) return { firstName: '', lastName: '' };
  const prefix = email.split('@')[0].trim();
  // Strip trailing numbers (e.g. suganth123 -> suganth)
  const cleaned = prefix.replace(/[0-9]+$/, '');
  const parts = cleaned.split(/[._\-+]+/).filter(Boolean);

  if (parts.length >= 2) {
    const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase();
    const last = parts.slice(1).map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
    return { firstName: first, lastName: last };
  } else if (parts.length === 1 && parts[0]) {
    const single = parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase();
    return { firstName: single, lastName: '' };
  }
  return { firstName: '', lastName: '' };
}

interface SignUpJourneyState {
  authMethod: 'google' | 'apple' | 'github' | 'slack' | 'email';
  email: string;
  password?: string;
  termsAccepted: boolean;
  firstName: string;
  lastName: string;
  jobTitle: string;
  marketingConsent: boolean;
  userId?: string;
}

// Social Icons
const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" className="su-social-icon">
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

const AppleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="su-social-icon">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.63-.78 1.06-1.85.94-2.93-.91.04-2.02.61-2.67 1.39-.58.67-1.08 1.76-.95 2.81 1.02.08 2.05-.51 2.68-1.27z" />
  </svg>
);

const GitHubIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="su-social-icon">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

const SlackIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" className="su-social-icon">
    <path
      fill="#E01E5A"
      d="M5.04 10.08a2.52 2.52 0 100-5.04 2.52 2.52 0 000 5.04zM6.3 10.08a2.52 2.52 0 105.04 0V5.04a2.52 2.52 0 10-5.04 0v5.04z"
    />
    <path
      fill="#36C5F0"
      d="M13.92 5.04a2.52 2.52 0 105.04 0 2.52 2.52 0 00-5.04 0zM13.92 6.3a2.52 2.52 0 100 5.04h5.04a2.52 2.52 0 100-5.04h-5.04z"
    />
    <path
      fill="#2EB67D"
      d="M18.96 13.92a2.52 2.52 0 100 5.04 2.52 2.52 0 000-5.04zM17.7 13.92a2.52 2.52 0 10-5.04 0v5.04a2.52 2.52 0 105.04 0v-5.04z"
    />
    <path
      fill="#ECB22E"
      d="M10.08 18.96a2.52 2.52 0 10-5.04 0 2.52 2.52 0 005.04 0zM10.08 17.7a2.52 2.52 0 100-5.04H5.04a2.52 2.52 0 100 5.04h5.04z"
    />
  </svg>
);

interface CreateAccountPageProps {
  initialStep?: 'methods' | 'terms' | 'profile';
}

export const CreateAccountPage: React.FC<CreateAccountPageProps> = ({ initialStep }) => {
  const navigate = useNavigate();
  const { step: routeStep } = useParams<{ step?: string }>();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, role, refreshUser, setAuthSession } = useAuth();
  const { showToast } = useStore();

  const [isSignUpFinished, setIsSignUpFinished] = useState(false);
  const [completedUserData, setCompletedUserData] = useState<{ email: string; name: string; role: string } | null>(null);

  // If already authenticated on initial page load (before starting signup journey), redirect to editor
  useEffect(() => {
    if (isAuthenticated && !isSignUpFinished) {
      clearStudioSession();
      navigate(getRoleHome(role), { replace: true });
    }
  }, []);

  // Load / initialize signup state
  const [journeyState, setJourneyState] = useState<SignUpJourneyState>(() => {
    try {
      const saved = sessionStorage.getItem(SIGNUP_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch { }
    return {
      authMethod: 'google',
      email: '',
      password: '',
      termsAccepted: false,
      firstName: '',
      lastName: '',
      jobTitle: '',
      marketingConsent: false,
    };
  });

  // Determine current active step: 'methods' | 'terms' | 'profile'
  const activeStep: 'methods' | 'terms' | 'profile' =
    initialStep ||
    (routeStep === 'terms' || searchParams.get('step') === 'terms'
      ? 'terms'
      : routeStep === 'profile' || searchParams.get('step') === 'profile'
        ? 'profile'
        : 'methods');

  // Sync state to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(SIGNUP_STORAGE_KEY, JSON.stringify(journeyState));
    } catch { }
  }, [journeyState]);

  // Pre-fill email from query param if available
  useEffect(() => {
    const qEmail = searchParams.get('email');
    if (qEmail && !journeyState.email) {
      setJourneyState((prev) => ({ ...prev, email: qEmail }));
      setEmailValue(qEmail);
    }
  }, [searchParams]);

  // Form states
  const [emailValue, setEmailValue] = useState(journeyState.email || '');
  const [passwordValue, setPasswordValue] = useState(journeyState.password || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Profile form state on Step 3 (automatically prefilled from email/social, editable manually)
  const [firstName, setFirstName] = useState(() => {
    if (journeyState.firstName) return journeyState.firstName;
    const emailToUse = journeyState.email || emailValue;
    return parseNameFromEmail(emailToUse).firstName;
  });
  const [lastName, setLastName] = useState(() => {
    if (journeyState.lastName) return journeyState.lastName;
    const emailToUse = journeyState.email || emailValue;
    return parseNameFromEmail(emailToUse).lastName;
  });
  const [selectedWork, setSelectedWork] = useState(journeyState.jobTitle || '');
  const [marketingOptIn, setMarketingOptIn] = useState(journeyState.marketingConsent || false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Automatically pre-fill name when reaching profile step if fields are currently empty
  useEffect(() => {
    const emailToUse = journeyState.email || emailValue;
    if (emailToUse) {
      const parsed = parseNameFromEmail(emailToUse);
      if (!firstName && (journeyState.firstName || parsed.firstName)) {
        setFirstName(journeyState.firstName || parsed.firstName);
      }
      if (!lastName && (journeyState.lastName || parsed.lastName)) {
        setLastName(journeyState.lastName || parsed.lastName);
      }
    }
  }, [journeyState.email, emailValue, journeyState.firstName, journeyState.lastName]);

  // Dismiss dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  // Handlers for Step 1: Methods
  const handleSelectSocial = async (provider: 'google' | 'apple' | 'github' | 'slack') => {
    setErrorMessage(null);
    let email = journeyState.email;
    let prefilledFirstName = journeyState.firstName;
    let prefilledLastName = journeyState.lastName;

    if (provider === 'google') {
      try {
        const googleProfile = await triggerGoogleLogin();
        if (googleProfile?.email) {
          email = googleProfile.email;
          prefilledFirstName = googleProfile.given_name || googleProfile.name?.split(' ')[0] || '';
          prefilledLastName = googleProfile.family_name || googleProfile.name?.split(' ').slice(1).join(' ') || '';
        }
      } catch (err: any) {
        const msg = err?.message || '';
        if (msg.includes('popup_closed') || msg.includes('cancel')) {
          showToast('Google sign-in was cancelled.');
          return;
        }
        email = email || `google_creator_${Math.floor(Math.random() * 900 + 100)}@gmail.com`;
      }
    } else {
      email = email || `${provider}_creator_${Math.floor(Math.random() * 900 + 100)}@example.com`;
    }

    if (!prefilledFirstName && email) {
      const parsed = parseNameFromEmail(email);
      prefilledFirstName = parsed.firstName;
      prefilledLastName = parsed.lastName;
    }

    setJourneyState((prev) => ({
      ...prev,
      authMethod: provider,
      email: email || prev.email,
      firstName: prefilledFirstName || prev.firstName,
      lastName: prefilledLastName || prev.lastName,
    }));

    navigate('/create-account/terms');
  };

  const handleContinueWithEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!emailValue.trim() || !emailValue.includes('@')) {
      setErrorMessage('Please enter a valid work email address.');
      return;
    }
    if (passwordValue.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    const trimmedEmail = emailValue.trim().toLowerCase();
    const parsed = parseNameFromEmail(trimmedEmail);

    setJourneyState((prev) => ({
      ...prev,
      authMethod: 'email',
      email: trimmedEmail,
      password: passwordValue,
      firstName: prev.firstName || parsed.firstName,
      lastName: prev.lastName || parsed.lastName,
    }));

    navigate('/create-account/terms');
  };

  // Handlers for Step 2: Terms
  const handleToggleTerms = (e: React.ChangeEvent<HTMLInputElement>) => {
    setJourneyState((prev) => ({
      ...prev,
      termsAccepted: e.target.checked,
    }));
  };

  const handleSignUpClick = () => {
    if (!journeyState.termsAccepted) return;

    const email = journeyState.email || emailValue.trim().toLowerCase() || 'creator@supermajor.io';
    let user = db.getUserByEmail(email);

    if (!user) {
      const newUserId = 'usr_' + Date.now();
      const baseUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9-]/g, '') || 'creator';
      let uniqueUsername = baseUsername;
      let counter = 2;
      while (db.getUserByUsername(uniqueUsername)) {
        uniqueUsername = `${baseUsername}-${counter}`;
        counter++;
      }

      const newUser: User = {
        id: newUserId,
        firstName: journeyState.firstName || '',
        lastName: journeyState.lastName || '',
        email,
        username: uniqueUsername,
        passwordHash: '',
        roleId: 'role_user',
        roleType: 'USER',
        organizationName: 'My Workspace',
        country: 'United States',
        jobTitle: journeyState.jobTitle || 'Creator',
        status: 'ACTIVE',
        emailVerified: true,
        mfaEnabled: false,
        failedLoginAttempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.saveUser(newUser);
      user = newUser;
    }

    setJourneyState((prev) => ({
      ...prev,
      userId: user?.id,
    }));

    navigate('/create-account/profile');
  };

  // Handlers for Step 3: Profile
  const isProfileComplete = firstName.trim().length > 0 && selectedWork.trim().length > 0;

  const handleCompleteProfile = () => {
    if (!isProfileComplete) return;

    const email = journeyState.email || emailValue.trim().toLowerCase() || 'creator@supermajor.io';
    let user = journeyState.userId ? db.getUserById(journeyState.userId) : db.getUserByEmail(email);

    if (!user) {
      user = {
        id: 'usr_' + Date.now(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email,
        username: email.split('@')[0].toLowerCase().replace(/[^a-z0-9-]/g, '') || 'creator',
        passwordHash: '',
        roleId: 'role_user',
        roleType: 'USER',
        organizationName: 'My Workspace',
        country: 'United States',
        jobTitle: selectedWork,
        status: 'ACTIVE',
        emailVerified: true,
        mfaEnabled: false,
        failedLoginAttempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else {
      user.firstName = firstName.trim();
      user.lastName = lastName.trim();
      user.jobTitle = selectedWork;
      user.updatedAt = new Date().toISOString();
    }


    db.saveUser(user);

    // Create session and set login state
    const { passwordHash: _, ...safeUser } = user;
    const session: Session = {
      id: 'sess_' + Date.now(),
      userId: user.id,
      token: 'jwt_token_' + Date.now(),
      ip: '127.0.0.1',
      userAgent: navigator.userAgent,
      browser: 'Chrome',
      os: 'Windows',
      location: 'Local Workspace',
      isCurrent: true,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 30).toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    db.saveSession(session);

    localStorage.setItem('super_major_auth_user', JSON.stringify(safeUser));
    localStorage.setItem('super_major_auth_session', JSON.stringify(session));

    try {
      sessionStorage.removeItem(SIGNUP_STORAGE_KEY);
    } catch { }

    // Automatically sign in at this session
    setAuthSession(safeUser, session);
    showToast(`Welcome to Super Major, ${firstName.trim()}!`);

    // Store completed user info for success screen
    setCompletedUserData({
      email,
      name: `${firstName.trim()} ${lastName.trim()}`,
      role: selectedWork,
    });
    setIsSignUpFinished(true);
  };

  // Dynamic titles and subtitles based on active step or finished state
  const stepMeta = isSignUpFinished
    ? {
      title: 'Account Created!',
      subtitle: 'You are now signed in to Super Major',
    }
    : {
      methods: {
        title: 'Create account',
        subtitle: 'Sign up to access your 3D studio workspace and continue creating amazing experiences.',
      },
      terms: {
        title: 'Create account',
        subtitle: 'Review and accept our workspace terms to continue.',
      },
      profile: {
        title: 'Update profile',
        subtitle: 'Tell us about yourself to tailor your 3D experience.',
      },
    }[activeStep];

  return (
    <AuthLayout
      title={stepMeta.title}
      subtitle={stepMeta.subtitle}
      heroHeadline="Next-Generation 3D & AR Commerce Engine"
      heroText="Collaborate with your team, configure photorealistic real-time 3D materials, and publish WebXR experiences across your digital channels."
    >
      <div className="su-card-anim">
        {errorMessage && (
          <div className="auth-alert error" role="alert">
            <AlertCircleIcon size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ── SUCCESS STATE: AUTOMATICALLY SIGNED IN + OPEN 3D TOOL BUTTON ── */}
        {isSignUpFinished ? (
          <div style={{ textAlign: 'center', padding: '6px 0 10px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#4ade80',
                display: 'grid',
                placeItems: 'center',
                margin: '4px auto 16px',
                border: '1.5px solid rgba(74, 222, 128, 0.35)',
              }}
            >
              <Check size={28} strokeWidth={2.5} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', marginBottom: '8px' }}>
              Welcome, {firstName.trim() || 'Creator'}!
            </h3>

            <p style={{ fontSize: '13px', color: 'rgba(255, 255, 255, 0.65)', lineHeight: 1.55, marginBottom: '20px' }}>
              Your account has been created and your workspace is now active. You can start creating, configuring materials, and publishing 3D models.
            </p>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '12px',
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '12px',
                marginBottom: '22px',
                textAlign: 'left',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, color: '#ffffff' }}>
                  {completedUserData?.name || `${firstName} ${lastName}`}
                </div>
                <div style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '11px', marginTop: '2px' }}>
                  {completedUserData?.email || journeyState.email} &bull; {completedUserData?.role || selectedWork}
                </div>
              </div>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '3px 8px',
                  borderRadius: '10px',
                  background: 'rgba(34, 197, 94, 0.18)',
                  color: '#4ade80',
                }}
              >
                ● Signed In
              </span>
            </div>

            <button
              type="button"
              className="auth-btn-primary"
              onClick={() => {
                clearStudioSession();
                refreshUser();
                window.location.href = getRoleHome(role);
              }}
            >
              <span>Open Super Major 3D Tool</span>
              <ArrowRightIcon size={16} />
            </button>
          </div>
        ) : (
          <>
            {/* ── STEP 1: CREATE ACCOUNT METHODS ── */}
            {activeStep === 'methods' && (
              <>
                <form onSubmit={handleContinueWithEmail} noValidate>
                  <div className="auth-form-group">
                    <div className="auth-input-wrapper">
                      <span className="auth-input-left-icon">
                        <MailIcon size={16} />
                      </span>
                      <input
                        id="su-email"
                        type="email"
                        className="has-left-icon"
                        placeholder="Email address"
                        autoComplete="email"
                        value={emailValue}
                        onChange={(e) => setEmailValue(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <PasswordInput
                    id="su-password"
                    placeholder="Password"
                    autoComplete="new-password"
                    value={passwordValue}
                    onChange={(e) => setPasswordValue(e.target.value)}
                    showLockIcon={true}
                  />

                  <button
                    type="submit"
                    className="auth-btn-primary"
                    style={{ marginTop: '16px' }}
                  >
                    <span>Create account</span>
                    <ArrowRightIcon size={16} />
                  </button>
                </form>

                <div className="auth-divider">
                  <span>OR CONTINUE WITH</span>
                </div>

                <div className="auth-social-stack">
                  <button
                    type="button"
                    className="btn-social-auth"
                    onClick={() => handleSelectSocial('google')}
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>

                  <button
                    type="button"
                    className="btn-social-auth"
                    onClick={() => handleSelectSocial('github')}
                  >
                    <GitHubIcon />
                    <span>Continue with GitHub</span>
                  </button>
                </div>

                <div className="auth-card-footer">
                  <span>Already have an account?</span>
                  <Link to="/login" className="auth-coral-link">
                    Sign in
                  </Link>
                </div>
              </>
            )}

            {/* ── STEP 2: TERMS OF SERVICE AGREEMENT ── */}
            {activeStep === 'terms' && (
              <>
                <div style={{ padding: '8px 0 4px' }}>
                  <label className="su-checkbox-row">
                    <input
                      type="checkbox"
                      checked={journeyState.termsAccepted}
                      onChange={handleToggleTerms}
                    />
                    <span className="su-checkbox-label">
                      I agree to the{' '}
                      <a
                        href="/legal/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Terms of Service
                      </a>
                      , incl. the{' '}
                      <a
                        href="/legal/security.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Acceptable Use Policy
                      </a>
                    </span>
                  </label>

                  <button
                    type="button"
                    className="auth-btn-primary"
                    disabled={!journeyState.termsAccepted}
                    onClick={handleSignUpClick}
                    style={{ marginTop: '14px' }}
                  >
                    <span>Continue</span>
                    <ArrowRightIcon size={16} />
                  </button>

                  <p className="su-footer-notice">
                    By continuing, you acknowledge Super Major's{' '}
                    <a href="/legal/privacy-policy.html" target="_blank" rel="noopener noreferrer">
                      Privacy Policy
                    </a>
                    .
                  </p>
                </div>

                <div className="su-bottom-nav">
                  <button
                    type="button"
                    className="su-back-btn"
                    onClick={() => navigate('/create-account')}
                  >
                    &larr; Back
                  </button>

                  <span>
                    Already have an account?{' '}
                    <Link to="/login" className="auth-link">
                      Sign in
                    </Link>
                  </span>
                </div>
              </>
            )}

            {/* ── STEP 3: UPDATE YOUR PROFILE ── */}
            {activeStep === 'profile' && (
              <>
                <p className="su-intro-text">
                  Please take a moment to complete the following fields and update your profile. This will
                  help us better understand your needs and provide you with a more tailored experience.
                  Thank you!
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCompleteProfile();
                  }}
                  noValidate
                >
                  {/* First Name & Last Name row */}
                  <div className="su-input-row">
                    <div className="auth-form-group" style={{ margin: 0 }}>
                      <label htmlFor="prof-first">First name</label>
                      <div className="auth-input-wrapper">
                        <input
                          id="prof-first"
                          type="text"
                          placeholder="First name"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          autoFocus
                          required
                        />
                      </div>
                    </div>

                    <div className="auth-form-group" style={{ margin: 0 }}>
                      <label htmlFor="prof-last">Last name</label>
                      <div className="auth-input-wrapper">
                        <input
                          id="prof-last"
                          type="text"
                          placeholder="Last name"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Custom Dropdown for Work Type matching Screen 4 */}
                  <div className="auth-form-group" style={{ position: 'relative' }}>
                    <label>What kind of work do you do?</label>
                    <div className="su-dropdown-wrap" ref={dropdownRef}>
                      <div
                        className={`su-dropdown-trigger ${isDropdownOpen ? 'open' : ''}`}
                        onClick={() => setIsDropdownOpen((prev) => !prev)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setIsDropdownOpen((prev) => !prev);
                          }
                        }}
                      >
                        {selectedWork ? (
                          <span className="selected-val">{selectedWork}</span>
                        ) : (
                          <span className="placeholder">What kind of work do you do?</span>
                        )}
                        <svg
                          className="arrow-icon"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M6 8l4 4 4-4" />
                        </svg>
                      </div>

                      {/* Dropdown Options Popup */}
                      {isDropdownOpen && (
                        <div className="su-dropdown-menu">
                          <div className="su-dropdown-header">What kind of work do you do?</div>
                          {WORK_TYPES.map((workOption) => (
                            <div
                              key={workOption}
                              className={`su-dropdown-item ${selectedWork === workOption ? 'active' : ''}`}
                              onClick={() => {
                                setSelectedWork(workOption);
                                setIsDropdownOpen(false);
                              }}
                            >
                              <span>{workOption}</span>
                              {selectedWork === workOption && (
                                <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
                                  <path
                                    fillRule="evenodd"
                                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Newsletter / marketing consent checkbox */}
                  <label className="su-checkbox-row">
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(e) => setMarketingOptIn(e.target.checked)}
                    />
                    <span className="su-checkbox-label">
                      Keep me posted on new features, AI presets, and helpful tips.
                    </span>
                  </label>

                  {/* Continue Action Button */}
                  <button
                    type="submit"
                    className="auth-btn-primary"
                    disabled={!isProfileComplete}
                    style={{ marginTop: '14px' }}
                  >
                    <span>Complete setup</span>
                    <ArrowRightIcon size={16} />
                  </button>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </AuthLayout>
  );
};
