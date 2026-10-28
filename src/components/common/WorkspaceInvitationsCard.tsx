import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../state/store';
import { db } from '../../services/db/database';
import { WorkspaceInvitation } from '../../types/invitation';
import { UsersIcon, CheckCircleIcon, CloseIcon, BoxIcon } from '../icons';

export const WorkspaceInvitationsCard: React.FC<{ style?: React.CSSProperties }> = ({ style }) => {
  const { currentUser } = useAuth();
  const { showToast, refreshTeamMembers } = useStore();
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadInvitations = useCallback(() => {
    if (!currentUser?.email) {
      setInvitations([]);
      return;
    }
    const pending = db.getPendingInvitationsForEmail(currentUser.email);
    setInvitations(pending);
  }, [currentUser?.email]);

  useEffect(() => {
    loadInvitations();

    const handleUpdate = () => {
      loadInvitations();
    };

    window.addEventListener('sm_invitations_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('sm_invitations_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadInvitations]);

  const handleAccept = async (invitation: WorkspaceInvitation) => {
    if (!currentUser) return;
    setProcessingId(invitation.id);
    try {
      const res = db.acceptInvitation(invitation.id, {
        id: currentUser.id,
        firstName: currentUser.firstName,
        lastName: currentUser.lastName,
        email: currentUser.email,
      });

      if (res.success) {
        showToast(`🎉 You joined "${invitation.workspaceName}" as ${invitation.role}!`);
        loadInvitations();
        refreshTeamMembers();
      } else {
        showToast(res.error || 'Failed to accept invitation');
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleDecline = async (invitation: WorkspaceInvitation) => {
    if (!currentUser) return;
    setProcessingId(invitation.id);
    try {
      const res = db.declineInvitation(invitation.id, {
        id: currentUser.id,
        firstName: currentUser.firstName,
        lastName: currentUser.lastName,
        email: currentUser.email,
      });

      if (res.success) {
        showToast(`Invitation to "${invitation.workspaceName}" declined`);
        loadInvitations();
      } else {
        showToast(res.error || 'Failed to decline invitation');
      }
    } finally {
      setProcessingId(null);
    }
  };

  if (invitations.length === 0) {
    return null;
  }

  return (
    <div
      className="workspace-invitations-container"
      style={{
        marginBottom: '24px',
        padding: '16px 20px',
        borderRadius: 'var(--r, 8px)',
        border: '1px solid rgba(44, 85, 232, 0.35)',
        background: 'linear-gradient(135deg, rgba(44, 85, 232, 0.06) 0%, rgba(44, 85, 232, 0.02) 100%)',
        boxShadow: '0 4px 16px rgba(44, 85, 232, 0.06)',
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'var(--blue, #2c55e8)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <UsersIcon size={16} />
          </div>
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: 'var(--ink, #111)' }}>
              Team Workspace Invitations
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--ink-2, #666)', margin: '2px 0 0 0' }}>
              You have been invited to collaborate on {invitations.length} workspace{invitations.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <span
          className="chip"
          style={{
            background: 'var(--blue, #2c55e8)',
            color: '#fff',
            fontWeight: 600,
            fontSize: '11px',
            padding: '3px 10px',
            borderRadius: '12px',
          }}
        >
          {invitations.length} Pending
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {invitations.map((inv) => {
          const isProcessing = processingId === inv.id;
          return (
            <div
              key={inv.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                background: 'var(--paper, #fff)',
                border: '1px solid var(--line, #e6e6e6)',
                borderRadius: 'var(--r-sm, 6px)',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ minWidth: '220px', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <BoxIcon size={15} style={{ color: 'var(--blue, #2c55e8)' }} />
                  <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--ink, #111)' }}>
                    {inv.workspaceName}
                  </span>
                  <span
                    className="chip"
                    style={{
                      fontSize: '11px',
                      background: 'rgba(44, 85, 232, 0.1)',
                      color: 'var(--blue, #2c55e8)',
                      fontWeight: 500,
                    }}
                  >
                    Role: {inv.role}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ink-2, #666)' }}>
                  Invited by <strong style={{ color: 'var(--ink, #111)' }}>{inv.inviterName}</strong> ({inv.inviterEmail}) &bull;{' '}
                  <span className="mono" style={{ fontSize: '11px' }}>
                    {new Date(inv.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <button
                  className="btn btn-pri"
                  disabled={isProcessing}
                  onClick={() => handleAccept(inv)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '32px',
                    padding: '0 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: isProcessing ? 'not-allowed' : 'pointer',
                  }}
                >
                  <CheckCircleIcon size={14} />
                  <span>{isProcessing ? 'Joining...' : 'Accept Invitation'}</span>
                </button>

                <button
                  className="btn btn-sec"
                  disabled={isProcessing}
                  onClick={() => handleDecline(inv)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '32px',
                    padding: '0 12px',
                    fontSize: '12px',
                    color: 'var(--ink-2, #666)',
                    cursor: isProcessing ? 'not-allowed' : 'pointer',
                  }}
                >
                  <CloseIcon size={13} />
                  <span>Decline</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
