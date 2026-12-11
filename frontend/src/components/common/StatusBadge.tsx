import React from 'react';
import { UserStatus } from '../../types/auth';

interface StatusBadgeProps {
  status: UserStatus;
  onlineStatus?: 'ONLINE' | 'OFFLINE';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, onlineStatus }) => {
  const isOnline = onlineStatus === 'ONLINE';

  switch (status) {
    case 'ACTIVE':
      if (onlineStatus) {
        if (isOnline) {
          return (
            <span className="badge-status active">
              <span className="dot" />
              Active - Online
            </span>
          );
        }
        return (
          <span
            className="badge-status"
            style={{
              background: 'var(--sunken)',
              color: 'var(--ink-2)',
            }}
          >
            <span className="dot" style={{ background: 'var(--ink-3)' }} />
            Active - Offline
          </span>
        );
      }
      return (
        <span className="badge-status active">
          <span className="dot" />
          Active
        </span>
      );
    case 'SUSPENDED':
      return (
        <span className="badge-status suspended">
          <span className="dot" />
          Suspended{onlineStatus ? (isOnline ? ' - Online' : ' - Offline') : ''}
        </span>
      );
    case 'LOCKED':
      return (
        <span className="badge-status locked">
          <span className="dot" />
          Locked{onlineStatus ? (isOnline ? ' - Online' : ' - Offline') : ''}
        </span>
      );
    case 'PENDING_VERIFICATION':
      return (
        <span className="badge-status pending">
          <span className="dot" />
          Pending Verification{onlineStatus ? (isOnline ? ' - Online' : ' - Offline') : ''}
        </span>
      );
    case 'INACTIVE':
    default:
      return (
        <span className="badge-status pending">
          <span className="dot" />
          Inactive{onlineStatus ? (isOnline ? ' - Online' : ' - Offline') : ''}
        </span>
      );
  }
};
