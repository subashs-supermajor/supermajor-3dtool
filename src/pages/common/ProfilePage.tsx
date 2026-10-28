import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/db/database';
import { authApi } from '../../services/api/authApi';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { checkPasswordStrength } from '../../services/crypto/security';
import { useStore } from '../../state/store';
import { RoleBadge } from '../../components/common/RoleBadge';
import { Modal } from '../../components/common/Modal';
import {
  SaveIcon,
  LockIcon,
  ShieldIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  BoxIcon,
  UsersIcon,
  SlidersIcon,
  TrashIcon,
} from '../../components/icons';

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, refreshUser, currentSession, role, logout } = useAuth();
  const { org, showToast } = useStore();

  const [activeTab, setActiveTab] = useState<'info' | 'security' | 'preferences'>('info');

  // Delete Account State
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const isDeleteConfirmed = deleteConfirmInput.trim().toLowerCase() === 'delete';

  // Personal Info Form
  const [firstName, setFirstName] = useState(currentUser?.firstName || '');
  const [lastName, setLastName] = useState(currentUser?.lastName || '');
  const [phone, setPhone] = useState(currentUser?.phone || '+1 (555) 234-5678');
  const [jobTitle, setJobTitle] = useState(currentUser?.jobTitle || '3D Digital Artist');

  // Password Change Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // MFA state
  const [mfaEnabled, setMfaEnabled] = useState(currentUser?.mfaEnabled || false);

  // Preferences
  const [loginAlerts, setLoginAlerts] = useState(true);
  const [validationAlerts, setValidationAlerts] = useState(true);
  const [publishAlerts, setPublishAlerts] = useState(true);
  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  const [selectedTimezone, setSelectedTimezone] = useState('America/New_York');

  // Sessions list
  const sessions = currentUser ? db.getUserSessions(currentUser.id) : [];

  const handleUpdateInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const user = db.getUserById(currentUser.id);
    if (user) {
      user.firstName = firstName;
      user.lastName = lastName;
      user.phone = phone;
      user.jobTitle = jobTitle;
      db.saveUser(user);
      refreshUser();
      showToast('Personal information updated successfully');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setPasswordError(null);

    const strength = checkPasswordStrength(newPassword);
    if (strength.score < 60) {
      setPasswordError('Please choose a stronger password meeting the security criteria.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await authApi.changePassword(currentUser.id, currentPassword, newPassword);
      if (res.success) {
        showToast('Password updated successfully');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordError(res.error || 'Failed to update password.');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleToggleMfa = () => {
    if (!currentUser) return;
    const user = db.getUserById(currentUser.id);
    if (user) {
      const nextState = !user.mfaEnabled;
      user.mfaEnabled = nextState;
      db.saveUser(user);
      setMfaEnabled(nextState);
      refreshUser();
      showToast(nextState ? '2FA enabled on your account' : '2FA disabled');
    }
  };

  const handleRevokeSession = (sessionId: string) => {
    db.revokeSession(sessionId);
    showToast('Session revoked');
  };

  const handleRevokeAllOtherSessions = () => {
    if (!currentUser || !currentSession) return;
    db.revokeAllUserSessions(currentUser.id, currentSession.id);
    showToast('All other active sessions revoked');
  };

  const handleDeleteAccount = async () => {
    if (!currentUser || !isDeleteConfirmed) return;
    setIsDeletingAccount(true);
    try {
      const userId = currentUser.id;
      const userEmail = currentUser.email;
      const userName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || userEmail;

      // 1. Delete user record from database
      db.deleteUser(userId);

      // 2. Revoke all user sessions
      db.revokeAllUserSessions(userId);

      // 3. Log event in audit log
      db.logEvent({
        userId,
        userEmail,
        userName,
        action: 'USER_DELETED',
        resource: `User: ${userId}`,
        resourceId: userId,
        ip: '127.0.0.1',
        device: 'Web Client (Profile Settings)',
        status: 'SUCCESS',
        details: `Account ${userEmail} permanently deleted by user.`,
      });

      // 4. Remove user-specific storage keys
      const userKey = userId || userEmail;
      const prefix = `supermajor_${userKey}_`;
      try {
        localStorage.removeItem(prefix + 'projects');
        localStorage.removeItem(prefix + 'archived');
        localStorage.removeItem(prefix + 'activity');
        localStorage.removeItem(prefix + 'org');
        localStorage.removeItem(prefix + 'team_members');
      } catch {}

      // 5. Log out current session
      await logout();
      showToast('Your account has been deleted successfully.');
      navigate('/login');
    } catch (err: any) {
      console.error('Failed to delete account:', err);
      showToast(err.message || 'Failed to delete account');
    } finally {
      setIsDeletingAccount(false);
      setIsDeleteAccountModalOpen(false);
      setDeleteConfirmInput('');
    }
  };

  const initials = `${firstName[0] || currentUser?.firstName?.[0] || 'U'}${lastName[0] || currentUser?.lastName?.[0] || ''}`.toUpperCase();

  const tabs: { id: 'info' | 'security' | 'preferences'; label: string; icon: React.ReactNode }[] = [
    { id: 'info', label: 'Personal Information', icon: <UsersIcon size={14} /> },
    { id: 'security', label: 'Password & Security', icon: <ShieldIcon size={14} /> },
    { id: 'preferences', label: 'Preferences & Alerts', icon: <SlidersIcon size={14} /> },
  ];

  return (
    <div className="admin-content-scroll">
      {/* Profile Banner Card */}
      <div
        className="settings-card"
        style={{
          marginBottom: '24px',
          background: 'linear-gradient(135deg, var(--paper) 0%, var(--sunken) 100%)',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--blue) 0%, #7A4DD6 100%)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: '22px',
                fontWeight: 700,
                boxShadow: '0 4px 16px rgba(44, 85, 232, 0.25)',
                border: '2px solid rgba(255, 255, 255, 0.2)',
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
                  {firstName} {lastName}
                </h1>
                {currentUser?.roleType && <RoleBadge role={currentUser.roleType} />}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px', color: 'var(--ink-2)' }}>
                <span>{currentUser?.email}</span>
                <span>&bull;</span>
                <span className="mono" style={{ fontSize: '12px' }}>{jobTitle}</span>
                <span>&bull;</span>
                <span className="chip" style={{ fontSize: '11px', padding: '2px 8px' }}>
                  {currentUser?.organizationName || org?.name || 'Studio Workspace'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="chip live" style={{ fontSize: '11px' }}>
              Account Active
            </span>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="settings-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`settings-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ── TAB 1: PERSONAL INFORMATION ── */}
      {activeTab === 'info' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Personal Identity &amp; Contact</h3>
                <p>Update your public creator profile and workspace contact details</p>
              </div>
            </div>

            <form onSubmit={handleUpdateInfo}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div className="settings-field">
                  <label>First Name</label>
                  <div className="settings-input-addon">
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Alex"
                    />
                  </div>
                </div>

                <div className="settings-field">
                  <label>Last Name</label>
                  <div className="settings-input-addon">
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Morgan"
                    />
                  </div>
                </div>
              </div>

              <div className="settings-field" style={{ marginBottom: '16px' }}>
                <label>Work Email Address</label>
                <div className="settings-input-addon">
                  <input
                    type="email"
                    value={currentUser?.email || ''}
                    disabled
                    style={{ background: 'var(--sunken)', cursor: 'not-allowed', color: 'var(--ink-2)' }}
                  />
                  <span className="addon-text">Verified</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '4px' }}>
                  Email address is managed by your workspace administrator.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                {/* <div className="settings-field">
                  <label>Phone Number</label>
                  <div className="settings-input-addon">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 000-0000"
                    />
                  </div>
                </div> */}

                <div className="settings-field">
                  <label>Workspace Job Title</label>
                  <div className="settings-input-addon">
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g. 3D Digital Artist"
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--line)', flexWrap: 'wrap', gap: '12px' }}>
                <button
                  type="submit"
                  className="btn btn-pri"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <SaveIcon size={14} />
                  <span>Save</span>
                </button>

                <button
                  type="button"
                  className="btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: 600,
                    padding: '8px 16px',
                    borderRadius: 'var(--r-sm)',
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                  onClick={() => {
                    setDeleteConfirmInput('');
                    setIsDeleteAccountModalOpen(true);
                  }}
                >
                  <TrashIcon size={14} />
                  <span>Delete Account</span>
                </button>
              </div>
            </form>
          </div>

        </div>
      )}

      {/* ── TAB 2: PASSWORD & SECURITY ── */}
      {activeTab === 'security' && (
        <div style={{ maxWidth: '720px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Change Password Card */}
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Change Account Password</h3>
                <p>Ensure your account uses a secure, high-entropy passphrase</p>
              </div>
            </div>

            {passwordError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: 'rgba(231,76,60,0.1)', color: '#e74c3c', borderRadius: 'var(--r-sm)', fontSize: '12px', marginBottom: '16px' }}>
                <AlertTriangleIcon size={16} />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword}>
              <div style={{ marginBottom: '14px' }}>
                <PasswordInput
                  label="Current Password"
                  placeholder="Enter your current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <PasswordInput
                  label="New Password"
                  placeholder="Enter a new strong password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <PasswordStrength password={newPassword} />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <PasswordInput
                  label="Confirm New Password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-pri"
                disabled={isUpdatingPassword}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <LockIcon size={14} />
                <span>{isUpdatingPassword ? 'Updating…' : 'Update Password'}</span>
              </button>
            </form>
          </div>

          {/* Two-Factor Authentication (2FA) */}
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Two-Factor Authentication (2FA)</h3>
                <p>Protect your creator access with time-based OTP codes (Google Authenticator, Authy)</p>
              </div>
            </div>

            <div className="settings-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              <div className="settings-row-info">
                <div className="settings-row-title">Enforce 2FA on Login</div>
                <div className="settings-row-desc">
                  {mfaEnabled
                    ? '2FA is active. A verification code will be requested on every sign-in.'
                    : '2FA is disabled. Enable to require an authenticator app code when logging in.'}
                </div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={mfaEnabled}
                  onChange={handleToggleMfa}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>

            {mfaEnabled && (
              <div style={{ marginTop: '16px', padding: '12px 14px', background: 'rgba(39,174,96,0.1)', borderRadius: 'var(--r-sm)', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--moss)' }}>
                <CheckCircleIcon size={16} />
                <span style={{ fontSize: '12px', fontWeight: 500 }}>
                  Two-Factor Authentication is currently active on your account.
                </span>
              </div>
            )}
          </div>

          {/* Active Device Sessions */}
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Active Device Sessions</h3>
                <p>Web browsers and workstations currently authenticated with your account</p>
              </div>
              <button
                type="button"
                className="btn btn-sec"
                style={{ fontSize: '11px', color: 'var(--red, #e74c3c)', height: '28px' }}
                onClick={handleRevokeAllOtherSessions}
              >
                Logout All Other Devices
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {sessions.length === 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    background: 'var(--sunken)',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--line-2)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: 'var(--r-sm)', background: 'var(--blue-bg)', color: 'var(--blue)', display: 'grid', placeItems: 'center' }}>
                      <BoxIcon size={16} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px' }}>Current Browser Session</div>
                      <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>127.0.0.1 &bull; Active Now</div>
                    </div>
                  </div>
                  <span className="chip live" style={{ fontSize: '10px' }}>Current Device</span>
                </div>
              ) : (
                sessions.map((ses) => (
                  <div
                    key={ses.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      background: 'var(--sunken)',
                      borderRadius: 'var(--r-sm)',
                      border: '1px solid var(--line-2)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: 'var(--r-sm)', background: 'var(--blue-bg)', color: 'var(--blue)', display: 'grid', placeItems: 'center' }}>
                        <BoxIcon size={16} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>{ses.browser} on {ses.os}</span>
                          {ses.id === currentSession?.id && <span className="chip live" style={{ fontSize: '10px' }}>Current</span>}
                        </div>
                        <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                          IP: {ses.ip} &bull; Location: {ses.location} &bull; Last active: {new Date(ses.lastActiveAt).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>

                    {ses.id !== currentSession?.id && (
                      <button
                        type="button"
                        className="btn btn-sec"
                        style={{ height: '26px', padding: '0 10px', fontSize: '11px', color: 'var(--red, #e74c3c)' }}
                        onClick={() => handleRevokeSession(ses.id)}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: PREFERENCES & ALERTS ── */}
      {activeTab === 'preferences' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Localization &amp; Interface</h3>
                <p>Preferred language and timezone formatting</p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
              <div className="settings-field">
                <label>Display Language</label>
                <div className="settings-input-addon">
                  <select
                    value={selectedLanguage}
                    onChange={(e) => setSelectedLanguage(e.target.value)}
                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--ink)', fontSize: '13px', outline: 'none' }}
                  >
                    <option value="en-US">English (United States)</option>
                    <option value="en-GB">English (United Kingdom)</option>
                    <option value="fr-FR">French (Français)</option>
                    <option value="de-DE">German (Deutsch)</option>
                    <option value="ja-JP">Japanese (日本語)</option>
                  </select>
                </div>
              </div>

              <div className="settings-field">
                <label>System Timezone</label>
                <div className="settings-input-addon">
                  <select
                    value={selectedTimezone}
                    onChange={(e) => setSelectedTimezone(e.target.value)}
                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--ink)', fontSize: '13px', outline: 'none' }}
                  >
                    <option value="America/New_York">America/New_York (EST / EDT)</option>
                    <option value="America/Los_Angeles">America/Los_Angeles (PST / PDT)</option>
                    <option value="Europe/London">Europe/London (GMT / BST)</option>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC (Universal Time)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Notification Preferences</h3>
                <p>Control what workspace activity triggers email and desktop alerts</p>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-title">Security &amp; Login Alerts</div>
                <div className="settings-row-desc">Receive instant email alerts whenever your account is accessed from a new device or IP</div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={loginAlerts}
                  onChange={() => setLoginAlerts(!loginAlerts)}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-title">3D Model Validation &amp; Warning Alerts</div>
                <div className="settings-row-desc">Notify when geometry exceeds polygon thresholds or textures fail WebXR checks</div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={validationAlerts}
                  onChange={() => setValidationAlerts(!validationAlerts)}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>

            <div className="settings-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              <div className="settings-row-info">
                <div className="settings-row-title">Live 3D Publishing Confirmations</div>
                <div className="settings-row-desc">Notify when models are deployed live with public viewer URLs</div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={publishAlerts}
                  onChange={() => setPublishAlerts(!publishAlerts)}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>

            <div style={{ marginTop: '20px' }}>
              <button
                type="button"
                className="btn btn-pri"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={() => showToast('Preferences saved successfully')}
              >
                <SaveIcon size={14} />
                <span>Save Preferences</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Delete Account Confirmation Modal */}
      <Modal
        isOpen={isDeleteAccountModalOpen}
        onClose={() => {
          if (!isDeletingAccount) {
            setIsDeleteAccountModalOpen(false);
            setDeleteConfirmInput('');
          }
        }}
      >
        <div style={{ padding: '24px 24px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <TrashIcon size={20} />
            </div>

            <div style={{ flex: 1 }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                Are you sure to delete the account
              </h3>
              <p
                style={{
                  fontSize: '13px',
                  color: 'var(--ink-2)',
                  lineHeight: 1.5,
                  marginTop: '8px',
                  marginBottom: '16px',
                }}
              >
                This will permanently delete your account (<strong>{currentUser?.email}</strong>), along with all your projects, 3D models, variants, and configurations. This action cannot be reversed.
              </p>

              <div style={{ marginBottom: '8px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    color: 'var(--ink)',
                    marginBottom: '6px',
                  }}
                >
                  Please type <strong style={{ color: '#ef4444' }}>delete</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder='Type "delete" here'
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    border: isDeleteConfirmed ? '1.5px solid #ef4444' : '1px solid var(--line)',
                    borderRadius: 'var(--r-sm)',
                    fontSize: '13px',
                    background: 'var(--paper)',
                    color: 'var(--ink)',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          className="mfoot"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
            padding: '14px 24px',
            background: 'var(--bg, #F7F5F1)',
            borderTop: '1px solid var(--line)',
          }}
        >
          <button
            type="button"
            className="btn btn-sec"
            onClick={() => {
              setIsDeleteAccountModalOpen(false);
              setDeleteConfirmInput('');
            }}
            disabled={isDeletingAccount}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={!isDeleteConfirmed || isDeletingAccount}
            onClick={handleDeleteAccount}
            style={{
              background: isDeleteConfirmed ? '#ef4444' : 'var(--sunken, #eae8e4)',
              color: isDeleteConfirmed ? '#ffffff' : 'var(--ink-3, #999)',
              cursor: isDeleteConfirmed ? 'pointer' : 'not-allowed',
              opacity: isDeleteConfirmed ? 1 : 0.6,
              fontWeight: 600,
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 18px',
              borderRadius: 'var(--r-sm)',
              transition: 'all 0.15s ease',
            }}
          >
            <TrashIcon size={14} />
            <span>{isDeletingAccount ? 'Deleting...' : 'Delete'}</span>
          </button>
        </div>
      </Modal>
    </div>
  );
};

