import React from 'react';
import { useAuth } from '../../context/AuthContext';

interface UserBadgeProps {
  /** Makes the badge a button (e.g. to open Profile & Security); without it the badge only shows who is signed in. */
  onClick?: () => void;
  /** Tooltip / accessible label; defaults to the user's name. */
  title?: string;
}

/** The signed-in user's avatar, shared by the workspace header and the editor header. */
export const UserBadge: React.FC<UserBadgeProps> = ({ onClick, title }) => {
  const { currentUser } = useAuth();

  const displayName =
    [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ').trim() ||
    currentUser?.username ||
    currentUser?.email ||
    'Account';
  const initials = (
    (currentUser?.firstName?.[0] || '') + (currentUser?.lastName?.[0] || '') ||
    (currentUser?.username || currentUser?.email || '?').slice(0, 2)
  ).toUpperCase();
  const label = title || displayName;

  const avatar = currentUser?.avatar ? (
    <img className="hdr-user__avatar" src={currentUser.avatar} alt="" />
  ) : (
    <span className="hdr-user__avatar" aria-hidden="true">{initials}</span>
  );

  if (onClick) {
    return (
      <button type="button" className="hdr-user" onClick={onClick} aria-label={label} title={label}>
        {avatar}
      </button>
    );
  }

  return (
    <span className="hdr-user hdr-user--static" role="img" aria-label={label} title={label}>
      {avatar}
    </span>
  );
};
