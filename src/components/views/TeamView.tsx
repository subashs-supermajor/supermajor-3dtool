import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../../state/store';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/db/database';
import { WorkspaceInvitation } from '../../types/invitation';
import { InviteMemberModal } from '../modals/InviteMemberModal';
import { WorkspaceInvitationsCard } from '../common/WorkspaceInvitationsCard';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';
import { UsersIcon, PlusIcon, CloseIcon } from '../icons';

export const TeamView: React.FC = () => {
  const { org, teamMembers, removeTeamMember, cancelTeamInvitation, showToast } = useStore();
  const { currentUser } = useAuth();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<(typeof teamMembers)[number] | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<WorkspaceInvitation[]>([]);

  const loadPendingInvitations = useCallback(() => {
    if (!currentUser?.email) {
      setPendingInvitations([]);
      return;
    }
    const invs = db.getInvitationsByInviter(currentUser.email).filter((i) => i.status === 'PENDING');
    setPendingInvitations(invs);
  }, [currentUser?.email]);

  useEffect(() => {
    loadPendingInvitations();

    const handleUpdate = () => {
      loadPendingInvitations();
    };

    window.addEventListener('sm_invitations_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('sm_invitations_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadPendingInvitations]);

  const handleCancelInvite = (invitationId: string) => {
    cancelTeamInvitation(invitationId);
    loadPendingInvitations();
  };

  const handleResendInvite = (inv: WorkspaceInvitation) => {
    db.addNotification({
      recipientEmail: inv.inviteeEmail,
      title: 'Workspace Invitation (Reminder)',
      message: `${inv.inviterName || 'A collaborator'} reminded you to join "${inv.workspaceName}" as ${inv.role}.`,
      type: 'INVITE_RECEIVED',
      invitationId: inv.id,
    });
    showToast(`Invitation reminder sent to ${inv.inviteeEmail}`);
  };

  return (
    <div>
      {/* Invitations sent to current user */}
      <WorkspaceInvitationsCard />

      <div className="phead">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="chip" style={{ background: 'var(--blue-bg)', color: 'var(--blue)', fontWeight: 600, fontSize: '11px' }}>
              WORKSPACE TEAM
            </span>
            <span className="chip" style={{ fontSize: '11px' }}>{org.name}</span>
          </div>
          <h1>Team members</h1>
          <div className="sub">
            {teamMembers.length} active member{teamMembers.length !== 1 ? 's' : ''} of {org.seats.t} seats used
            {pendingInvitations.length > 0 && (
              <span style={{ color: 'var(--ochre, #d2622f)', fontWeight: 600, marginLeft: '8px' }}>
                &bull; {pendingInvitations.length} pending invitation{pendingInvitations.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
        <div className="sp" />
        <button
          className="btn btn-pri"
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setInviteOpen(true)}
        >
          <PlusIcon size={14} />
          <span>Invite member</span>
        </button>
      </div>

      {/* Pending Invitations Section */}
      {pendingInvitations.length > 0 && (
        <div style={{ marginBottom: '28px', marginTop: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink-2)' }}>
              Pending Invitations ({pendingInvitations.length})
            </h3>
            <span className="chip" style={{ background: 'rgba(210, 98, 47, 0.1)', color: 'var(--ochre, #d2622f)', fontSize: '10px', fontWeight: 600 }}>
              Awaiting Acceptance
            </span>
          </div>
          <div className="act">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="actrow"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '12px 16px',
                  background: 'rgba(245, 246, 250, 0.6)',
                  border: '1px dashed var(--line-2, #ddd)',
                  borderRadius: 'var(--r-sm)',
                  marginBottom: '8px',
                }}
              >
                <span
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: 'var(--sunken, #eee)',
                    border: '1.5px dashed var(--ink-3)',
                    color: 'var(--ink-2)',
                    display: 'grid',
                    placeItems: 'center',
                    font: '600 12px Inter',
                    flex: '0 0 auto',
                  }}
                >
                  {(inv.inviteeName?.[0] || inv.inviteeEmail?.[0] || 'U').toUpperCase()}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>{inv.inviteeName}</span>
                  <span className="who" style={{ fontSize: '12px', color: 'var(--ink-3)' }}>
                    {inv.inviteeEmail} &bull; Invited {new Date(inv.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </div>

                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="chip" style={{ fontSize: '11px', fontWeight: 500 }}>
                    {inv.role}
                  </span>
                  <span
                    className="chip"
                    style={{
                      fontSize: '10px',
                      background: 'rgba(210, 98, 47, 0.12)',
                      color: 'var(--ochre, #d2622f)',
                      fontWeight: 600,
                    }}
                  >
                    Pending Acceptance
                  </span>
                  <button
                    onClick={() => handleResendInvite(inv)}
                    className="btn btn-gh"
                    style={{ height: '28px', padding: '0 8px', fontSize: '11px' }}
                    title="Send reminder notification to invitee"
                  >
                    Resend
                  </button>
                  <button
                    onClick={() => handleCancelInvite(inv.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--ink-3)',
                      fontSize: '11px',
                      cursor: 'pointer',
                      padding: '4px 8px',
                      borderRadius: 'var(--r-sm)',
                      transition: 'color var(--fast)',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = '#e74c3c')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-3)')}
                    title="Cancel pending invitation"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Members Section */}
      <div style={{ marginTop: '16px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink-2)' }}>
          Active Team Members ({teamMembers.length})
        </h3>
        {teamMembers.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '56px 24px',
              background: 'var(--paper)',
              border: '1px dashed var(--line-2)',
              borderRadius: 'var(--r)',
              marginTop: '10px',
            }}
          >
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                background: 'var(--blue-bg)',
                color: 'var(--blue)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '14px',
              }}
            >
              <UsersIcon size={24} />
            </div>
            <h3 style={{ fontSize: '16px', fontWeight: 600, margin: '0 0 6px 0' }}>No active team members yet</h3>
            <p style={{ fontSize: '13px', color: 'var(--ink-2)', maxWidth: '400px', margin: '0 auto 20px auto', lineHeight: 1.5 }}>
              Invite collaborators to join <b>{org.name}</b>. When they accept your invitation from their dashboard, they will appear here.
            </p>
            <button
              className="btn btn-pri"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', margin: '0 auto' }}
              onClick={() => setInviteOpen(true)}
            >
              <PlusIcon size={14} />
              <span>Invite First Team Member</span>
            </button>
          </div>
        ) : (
          <div className="act">
            {teamMembers.map((m) => (
              <div key={m.id} className="actrow" style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 16px' }}>
                <span
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: m.bg || 'var(--blue)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    font: '600 12px Inter',
                    flex: '0 0 auto',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                  }}
                >
                  {m.initial}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>{m.name}</span>
                  <span className="who" style={{ fontSize: '12px', color: 'var(--ink-3)' }}>{m.email}</span>
                </div>

                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="chip" style={{ fontSize: '11px', fontWeight: 500 }}>
                    {m.role}
                  </span>
                  <span className="chip live" style={{ fontSize: '10px' }}>
                    Active
                  </span>
                  <button
                    onClick={() => setMemberToRemove(m)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--ink-3)',
                      fontSize: '11px',
                      cursor: 'pointer',
                      padding: '4px 8px',
                      borderRadius: 'var(--r-sm)',
                      transition: 'color var(--fast)',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = '#e74c3c')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-3)')}
                    title="Remove from workspace"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="note" style={{ marginTop: '24px' }}>
        Invitees will receive an invitation on their dashboard and must accept before becoming active team members.
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(memberToRemove)}
        title="Remove team member"
        itemName={memberToRemove?.name || ''}
        confirmLabel="Remove member"
        message={
          <>
            <strong style={{ color: 'var(--ink)' }}>{memberToRemove?.name}</strong> ({memberToRemove?.email}) will lose access to{' '}
            <b>{org.name}</b>. You can invite them again later.
          </>
        }
        onClose={() => setMemberToRemove(null)}
        onConfirm={() => {
          if (memberToRemove) removeTeamMember(memberToRemove.id);
        }}
      />

      <InviteMemberModal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
      />
    </div>
  );
};

