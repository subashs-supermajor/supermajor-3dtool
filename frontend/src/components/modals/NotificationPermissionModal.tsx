import React from 'react';
import { Modal } from '../common/Modal';
import { useStore } from '../../state/store';
import { UsersIcon, BoxIcon, CheckCircleIcon, ShieldIcon } from '../icons';

interface NotificationPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationPermissionModal: React.FC<NotificationPermissionModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { org, requestNotificationPermission } = useStore();

  const handleAllow = async () => {
    await requestNotificationPermission();
    onClose();
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem('sm_notifications_prompted', 'true');
    } catch {}
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleDismiss} maxWidth={490}>
      <div style={{ padding: '24px 24px 20px 24px' }}>
        {/* Header with Glowing Notification Bell */}
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <div
            style={{
              position: 'relative',
              width: '54px',
              height: '54px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(44, 85, 232, 0.12) 0%, rgba(122, 77, 214, 0.18) 100%)',
              border: '1px solid rgba(44, 85, 232, 0.25)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '12px',
              boxShadow: '0 8px 20px rgba(44, 85, 232, 0.12)',
            }}
          >
            <span style={{ fontSize: '24px', lineHeight: 1 }}>🔔</span>
            <span
              style={{
                position: 'absolute',
                top: '1px',
                right: '1px',
                width: '11px',
                height: '11px',
                borderRadius: '50%',
                background: '#2ecc71',
                border: '2px solid var(--paper, #ffffff)',
                boxShadow: '0 0 4px rgba(46, 204, 113, 0.6)',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
            <span
              className="chip"
              style={{
                background: 'rgba(44, 85, 232, 0.08)',
                color: 'var(--blue, #2c55e8)',
                fontWeight: 600,
                fontSize: '10.5px',
                letterSpacing: '0.6px',
                textTransform: 'uppercase',
                padding: '4px 10px',
                borderRadius: '12px',
                border: '1px solid rgba(44, 85, 232, 0.16)',
              }}
            >
              Workspace Collaboration
            </span>
          </div>

          <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px 0', letterSpacing: '-0.3px', color: 'var(--ink, #1c1b18)' }}>
            Enable Real-Time Alerts
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--ink-2, #666)', lineHeight: 1.5, margin: '0 auto', maxWidth: '400px' }}>
            Get instant desktop and workspace notifications when teammates collaborate on <b>{org.name}</b>.
          </p>
        </div>

        {/* Feature Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '13px 16px',
              background: 'var(--sunken, #f7f6f2)',
              borderRadius: '10px',
              border: '1px solid var(--line-2, rgba(0,0,0,0.06))',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(44, 85, 232, 0.1)',
                color: 'var(--blue, #2c55e8)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <UsersIcon size={16} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink, #1c1b18)', lineHeight: 1.3 }}>
                Team Invitations &amp; Joins
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-2, #666)', marginTop: '2px', lineHeight: 1.4 }}>
                Instant confirmation when newly invited creators and reviewers join your workspace.
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '13px 16px',
              background: 'var(--sunken, #f7f6f2)',
              borderRadius: '10px',
              border: '1px solid var(--line-2, rgba(0,0,0,0.06))',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(39, 174, 96, 0.1)',
                color: 'var(--moss, #27ae60)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <BoxIcon size={16} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink, #1c1b18)', lineHeight: 1.3 }}>
                3D Spec &amp; Pipeline Checks
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-2, #666)', marginTop: '2px', lineHeight: 1.4 }}>
                Automated alerts on polygon count budget overages, texture sizes, and WebXR readiness.
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '13px 16px',
              background: 'var(--sunken, #f7f6f2)',
              borderRadius: '10px',
              border: '1px solid var(--line-2, rgba(0,0,0,0.06))',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(122, 77, 214, 0.1)',
                color: '#7A4DD6',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <CheckCircleIcon size={16} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink, #1c1b18)', lineHeight: 1.3 }}>
                Live Publishing Releases
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-2, #666)', marginTop: '2px', lineHeight: 1.4 }}>
                Get notified when models go live with public shareable links and embed codes.
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '16px',
            borderTop: '1px solid var(--line, rgba(0,0,0,0.08))',
            marginTop: '8px',
          }}
        >
          <button
            type="button"
            className="btn btn-sec"
            style={{ height: '38px', fontSize: '13px', fontWeight: 500, padding: '0 18px', borderRadius: '8px' }}
            onClick={handleDismiss}
          >
            Maybe Later
          </button>
          <button
            type="button"
            className="btn btn-pri"
            style={{
              height: '38px',
              fontSize: '13px',
              fontWeight: 600,
              padding: '0 20px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(44, 85, 232, 0.25)',
              cursor: 'pointer',
            }}
            onClick={handleAllow}
          >
            <span>Allow Notifications</span>
            <span style={{ fontSize: '14px' }}>&rarr;</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
