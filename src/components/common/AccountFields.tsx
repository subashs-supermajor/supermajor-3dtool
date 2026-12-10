import React from 'react';
import { db } from '../../services/db/database';

const selectStyle: React.CSSProperties = {
  width: '100%',
  height: '38px',
  padding: '0 10px',
  borderRadius: 'var(--r-sm)',
  border: '1px solid var(--line-2)',
};

/** Every role, built-in and custom; picking one sets both the role and its permissions. */
export const RoleSelect: React.FC<{
  id?: string;
  value: string;
  onChange: (roleId: string) => void;
  disabled?: boolean;
}> = ({ id, value, onChange, disabled }) => {
  const roles = db.getRoles();
  return (
    <select id={id} className="auth-input-wrapper" style={selectStyle} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {roles.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
          {r.isSystem ? '' : ' (custom)'}
        </option>
      ))}
    </select>
  );
};

/** The workspaces a user can belong to. */
export const OrganizationSelect: React.FC<{
  id?: string;
  value: string;
  onChange: (organizationId: string) => void;
}> = ({ id, value, onChange }) => {
  const orgs = db.getOrganizations();
  return (
    <select id={id} className="auth-input-wrapper" style={selectStyle} value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="" disabled>
        Choose a workspace
      </option>
      {orgs.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
};
