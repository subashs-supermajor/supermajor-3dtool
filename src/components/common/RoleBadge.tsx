import React from 'react';
import { RoleType } from '../../types/auth';

interface RoleBadgeProps {
  role: RoleType;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
  switch (role) {
    case 'SUPER_ADMIN':
      return <span className="badge-role super_admin">Super Admin</span>;
    case 'ADMIN':
      return <span className="badge-role admin">Admin</span>;
    case 'USER':
      return <span className="badge-role user">Client / User</span>;
    default:
      return <span className="badge-role user">{role}</span>;
  }
};
