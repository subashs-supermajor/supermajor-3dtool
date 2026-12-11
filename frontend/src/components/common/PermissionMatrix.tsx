import React from 'react';
import { RolePermissionsMap, PermissionCategory, PermissionAction } from '../../types/auth';

interface PermissionMatrixProps {
  permissions: RolePermissionsMap;
  readOnly?: boolean;
  onChange?: (updated: RolePermissionsMap) => void;
}

interface CategoryDefinition {
  key: PermissionCategory;
  label: string;
  actions: PermissionAction[];
}

const CATEGORIES: CategoryDefinition[] = [
  { key: 'users', label: 'Users Management', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'projects', label: '3D Projects & Assets', actions: ['view', 'create', 'edit', 'delete', 'export', 'manage'] },
  { key: 'settings', label: 'System Settings', actions: ['view', 'edit', 'manage'] },
  { key: 'reports', label: 'Analytics & Reports', actions: ['view', 'export'] },
  { key: 'billing', label: 'Billing & Plans', actions: ['view', 'manage'] },
  { key: 'system', label: 'System Infrastructure', actions: ['view', 'manage'] },
];

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'export', 'manage'];

export const PermissionMatrix: React.FC<PermissionMatrixProps> = ({
  permissions,
  readOnly = false,
  onChange,
}) => {
  const togglePermission = (category: PermissionCategory, action: PermissionAction) => {
    if (readOnly || !onChange) return;
    const currentActions = permissions[category] || [];
    let updatedActions: PermissionAction[];

    if (currentActions.includes(action)) {
      updatedActions = currentActions.filter((a) => a !== action);
    } else {
      updatedActions = [...currentActions, action];
    }

    onChange({
      ...permissions,
      [category]: updatedActions,
    });
  };

  return (
    <div className="data-table-container">
      <div className="table-responsive">
        <table className="perm-matrix-table">
          <thead>
            <tr>
              <th style={{ width: '30%' }}>Category</th>
              <th>View</th>
              <th>Create</th>
              <th>Edit</th>
              <th>Delete</th>
              <th>Export</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map((cat) => (
              <tr key={cat.key}>
                <td>
                  <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{cat.label}</span>
                </td>
                {ALL_ACTIONS.map((action) => {
                  const isSupported = cat.actions.includes(action);
                  const isChecked = (permissions[cat.key] || []).includes(action);

                  return (
                    <td key={action}>
                      {isSupported ? (
                        <label className="perm-check-cell">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={readOnly}
                            onChange={() => togglePermission(cat.key, action)}
                          />
                        </label>
                      ) : (
                        <span style={{ color: 'var(--ink-3)', opacity: 0.3 }}>&mdash;</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
