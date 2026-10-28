import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircleIcon, PlusIcon, UsersIcon } from '../icons';
import { Menu } from '../common/Menu';
import { useStore } from '../../state/store';
import { useAuth } from '../../context/AuthContext';
import { InviteMemberModal } from '../modals/InviteMemberModal';

interface RailProps {
  currentOrg: string;
  onSelectOrg: (orgName: string) => void;
  onSelectMember?: (memberId: string) => void;
  collapsed?: boolean;
}

export const Rail: React.FC<RailProps> = ({ currentOrg, onSelectOrg, collapsed = true }) => {
  const { teamMembers, showToast } = useStore();
  const { role } = useAuth();
  const [helpOpen, setHelpOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);
  const helpBtnRef = useRef<HTMLButtonElement>(null);

  const getDashboardPath = () => {
    if (role === 'SUPER_ADMIN') return '/super-admin/dashboard';
    if (role === 'ADMIN') return '/admin/dashboard';
    return '/projects';
  };

  const helpItems = [
    { text: 'Documentation', run: () => showToast('Documentation: Super Major v1.0.0') },
    { text: 'Keyboard shortcuts', key: '?', run: () => showToast('Keyboard Shortcuts: F (Fullscreen), Esc (Close/Cancel)') },
    { text: 'Contact support', run: () => showToast('Support: support@supermajor.io') },
  ];

  return (
    <nav className="rail" aria-label="Workspace team rail">
      {/* <Link
        to={getDashboardPath()}
        title="Super Major - Return to Dashboard"
        style={{
          textDecoration: 'none',
          color: '#fff',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'transform 0.15s ease',
        }}
      >
        {collapsed ? (
          <span className="brand-mark">SM</span>
        ) : (
          <span className="brand-name">Super Major</span>
        )}
      </Link> */}
      <div style={{ height: '6px' }} />

      {/* Dynamic Team Members added to this workspace */}
      {teamMembers.map((member) => (
        <button
          key={member.id}
          className={`ws ${activeMemberId === member.id ? 'on' : ''}`}
          style={{
            background: member.bg || 'var(--blue)',
            fontWeight: 600,
            fontSize: '11px',
            letterSpacing: '-0.5px',
            position: 'relative',
          }}
          title={`${member.name} (${member.role}) — ${member.email}`}
          onClick={() => {
            setActiveMemberId(member.id);
            showToast(`${member.name} (${member.role}) · ${member.email}`);
          }}
        >
          {member.initial}
        </button>
      ))}

      {/* Quick Invite Member Action on Rail */}
      <button
        className="ws"
        style={{
          background: 'transparent',
          border: '1px dashed rgba(255,255,255,0.3)',
          color: 'rgba(255,255,255,0.7)',
          fontSize: '14px',
          display: 'grid',
          placeItems: 'center',
          cursor: 'pointer',
        }}
        title="Invite new team member to workspace"
        onClick={() => setInviteOpen(true)}
      >
        +
      </button>

      <div className="sp" />

      <button
        ref={helpBtnRef}
        className="ib"
        style={{ color: 'rgba(255,255,255,.6)' }}
        aria-label="Help and resources"
        onClick={() => setHelpOpen(true)}
      >
        <HelpCircleIcon size={17} />
      </button>

      <Menu
        isOpen={helpOpen}
        anchorEl={helpBtnRef.current}
        items={helpItems}
        onClose={() => setHelpOpen(false)}
      />

      <InviteMemberModal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
      />
    </nav>
  );
};

