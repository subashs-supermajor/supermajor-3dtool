import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/db/database';
import { rolesApi } from '../../services/api/rolesApi';
import { Role, RolePermissionsMap, User } from '../../types/auth';
import { PermissionMatrix } from '../../components/common/PermissionMatrix';
import { Modal } from '../../components/common/Modal';
import { useStore } from '../../state/store';
import {
  PlusIcon,
  SaveIcon,
  ShieldIcon,
  TrashIcon,
  UndoIcon,
  UsersIcon,
  SearchIcon,
  ChevronDownIcon,
} from '../../components/icons';
import { INITIAL_PERMISSIONS } from '../../services/db/initialData';

const DEFAULT_NEW_ROLE_PERMISSIONS: RolePermissionsMap = {
  users: ['view'],
  projects: ['view', 'create'],
  settings: ['view'],
  reports: ['view'],
  billing: [],
  system: [],
};

export const SuperAdminRolesPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useStore();

  const [roles, setRoles] = useState<Role[]>(() => db.getRoles());
  const [users, setUsers] = useState<User[]>(() => db.getUsers());
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[1]?.id || 'role_admin');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [permissions, setPermissions] = useState<RolePermissionsMap>(() =>
    db.getRolePermissions(selectedRoleId)
  );

  const [createRoleModalOpen, setCreateRoleModalOpen] = useState(false);
  const [newRoleData, setNewRoleData] = useState({
    name: '',
    key: '',
    description: '',
  });
  const [newRolePermissions, setNewRolePermissions] = useState<RolePermissionsMap>(
    DEFAULT_NEW_ROLE_PERMISSIONS
  );

  const activeRole = roles.find((r) => r.id === selectedRoleId) || roles[0];
  const roleUsers = users.filter((u) => u.roleId === activeRole.id);
  const selectedUser = selectedUserId ? users.find((u) => u.id === selectedUserId) || null : null;
  const activeRoleUsersCount = roleUsers.length;

  // Filter users by search query in dropdown
  const filteredRoleUsers = roleUsers.filter((u) => {
    if (!userSearchQuery.trim()) return true;
    const q = userSearchQuery.toLowerCase();
    const fullName = `${u.firstName} ${u.lastName}`.toLowerCase();
    const email = u.email.toLowerCase();
    return fullName.includes(q) || email.includes(q);
  });

  // Handle clicking outside user dropdown
  useEffect(() => {
    if (!userDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userDropdownOpen]);

  const handleSelectRole = (roleId: string) => {
    setSelectedRoleId(roleId);
    setSelectedUserId(null);
    setUserDropdownOpen(false);
    setUserSearchQuery('');
    setPermissions(db.getRolePermissions(roleId));
  };

  const handleSelectUser = (userId: string | null) => {
    setSelectedUserId(userId);
    setUserDropdownOpen(false);
    setUserSearchQuery('');
    if (userId) {
      setPermissions(db.getUserPermissions(userId));
    } else {
      setPermissions(db.getRolePermissions(selectedRoleId));
    }
  };

  const handleSavePermissions = async () => {
    if (!currentUser) return;
    try {
      if (selectedUser) {
        await rolesApi.updateUserPermissions(currentUser, selectedUser.id, permissions);
        setUsers(db.getUsers());
        showToast(`Permissions saved specifically for ${selectedUser.firstName} ${selectedUser.lastName}`);
      } else {
        await rolesApi.updateRolePermissions(currentUser, selectedRoleId, permissions);
        showToast(`Permissions updated for role ${activeRole.name}`);
      }
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const handleResetPermissions = () => {
    if (selectedUser) {
      const roleBaseline = db.getRolePermissions(selectedRoleId);
      setPermissions(JSON.parse(JSON.stringify(roleBaseline)));
      showToast(
        `Permissions for ${selectedUser.firstName} reset to "${activeRole.name}" baseline. Click Save to persist.`
      );
    } else {
      const roleDefaults = INITIAL_PERMISSIONS[selectedRoleId] || DEFAULT_NEW_ROLE_PERMISSIONS;
      setPermissions(JSON.parse(JSON.stringify(roleDefaults)));
      showToast(`Permissions reset to defaults for "${activeRole.name}". Click Save to persist.`);
    }
  };

  const handleRevertUserToBaseline = async () => {
    if (!currentUser || !selectedUser) return;
    if (
      !window.confirm(
        `Remove custom overrides for ${selectedUser.firstName} ${selectedUser.lastName}? They will inherit all "${activeRole.name}" permissions.`
      )
    ) {
      return;
    }
    try {
      await rolesApi.resetUserPermissions(currentUser, selectedUser.id);
      const baseline = db.getRolePermissions(selectedRoleId);
      setPermissions(JSON.parse(JSON.stringify(baseline)));
      setUsers(db.getUsers());
      showToast(`Reverted ${selectedUser.firstName} to "${activeRole.name}" role baseline.`);
    } catch (err: any) {
      showToast(err.message || 'Failed to revert user permissions.');
    }
  };

  const handleDeleteRole = async (roleToDelete: Role) => {
    if (!currentUser) return;
    if (roleToDelete.isSystem) {
      showToast('System-defined default roles cannot be deleted.');
      return;
    }

    const assignedUsers = users.filter((u) => u.roleId === roleToDelete.id);
    const msg =
      assignedUsers.length > 0
        ? `There are ${assignedUsers.length} user(s) currently assigned to role "${roleToDelete.name}". Deleting this role cannot be undone. Are you sure you want to delete it?`
        : `Are you sure you want to delete the custom role "${roleToDelete.name}"? This action cannot be undone.`;

    if (!window.confirm(msg)) {
      return;
    }

    try {
      await rolesApi.deleteRole(currentUser, roleToDelete.id);
      const updatedRoles = db.getRoles();
      setRoles(updatedRoles);
      setSelectedUserId(null);
      if (selectedRoleId === roleToDelete.id) {
        const fallback = updatedRoles[1] || updatedRoles[0];
        if (fallback) {
          setSelectedRoleId(fallback.id);
          setPermissions(db.getRolePermissions(fallback.id));
        }
      }
      showToast(`Role "${roleToDelete.name}" deleted successfully.`);
    } catch (err: any) {
      showToast(err.message || 'Failed to delete role.');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      const created = await rolesApi.createRole(currentUser, {
        ...newRoleData,
        permissions: newRolePermissions,
      });
      const updatedRoles = db.getRoles();
      setRoles(updatedRoles);
      setSelectedRoleId(created.id);
      setSelectedUserId(null);
      setPermissions(db.getRolePermissions(created.id));
      showToast(`Role "${created.name}" created!`);
      setCreateRoleModalOpen(false);
      setNewRoleData({ name: '', key: '', description: '' });
      setNewRolePermissions(DEFAULT_NEW_ROLE_PERMISSIONS);
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const userHasCustomOverrides = selectedUser ? db.hasUserCustomPermissions(selectedUser.id) : false;

  return (
    <div className="admin-content-scroll">
      <div className="phead" style={{ marginBottom: '20px' }}>
        <div>
          <h1>Roles &amp; Granular Permissions Matrix</h1>
          <div className="sub">Define functional capabilities, data access policies, and operational boundaries</div>
        </div>
        <div className="sp" />
        <button
          className="btn btn-sec"
          onClick={() => {
            setNewRolePermissions(DEFAULT_NEW_ROLE_PERMISSIONS);
            setCreateRoleModalOpen(true);
          }}
        >
          <PlusIcon size={14} />
          <span>New Custom Role</span>
        </button>
      </div>

      {/* Role Selection Tabs */}
      <div className="settings-tabs">
        {roles.map((r) => {
          const userCount = users.filter((u) => u.roleId === r.id).length;
          const isSelected = r.id === selectedRoleId;

          return (
            <button
              key={r.id}
              className={`settings-tab-btn ${isSelected ? 'active' : ''}`}
              onClick={() => handleSelectRole(r.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>{r.name}</span>
              {r.isSystem && (
                <span className="chip" style={{ fontSize: '9px', padding: '1px 6px' }}>
                  System
                </span>
              )}
              <span
                className="chip"
                style={{
                  fontSize: '10px',
                  padding: '1px 6px',
                  background: isSelected ? 'rgba(0, 0, 0, 0.08)' : 'var(--sunken)',
                  color: isSelected ? 'var(--ink)' : 'var(--ink-2)',
                  fontWeight: 500,
                  borderRadius: '999px',
                }}
                title={`${userCount} user${userCount === 1 ? '' : 's'} assigned to this role`}
              >
                {userCount} {userCount === 1 ? 'user' : 'users'}
              </span>

              {!r.isSystem && (
                <span
                  role="button"
                  tabIndex={0}
                  title={`Delete role "${r.name}"`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteRole(r);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '18px',
                    height: '18px',
                    borderRadius: '4px',
                    marginLeft: '2px',
                    color: 'var(--ink-3)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#ef4444';
                    e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.12)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--ink-3)';
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <TrashIcon size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Role & User Scope Card (below tabs) */}
      <div
        style={{
          background: 'var(--paper)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--r-md)',
          padding: '18px 20px',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          {selectedUser ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600 }}>
                  {selectedUser.firstName} {selectedUser.lastName}
                </h3>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--ink-3)' }}>
                  ({selectedUser.email})
                </span>
                <span className="chip" style={{ fontSize: '10px', padding: '1px 7px' }}>
                  Role: {activeRole.name}
                </span>
                {selectedUser.organizationName && (
                  <span className="chip" style={{ fontSize: '10px', padding: '1px 7px' }}>
                    {selectedUser.organizationName}
                  </span>
                )}
                {userHasCustomOverrides ? (
                  <span
                    className="chip"
                    style={{
                      fontSize: '11px',
                      padding: '2px 8px',
                      background: 'rgba(59, 130, 246, 0.12)',
                      color: 'var(--blue, #3b82f6)',
                      fontWeight: 600,
                    }}
                  >
                    Custom User Overrides Active
                  </span>
                ) : (
                  <span className="chip" style={{ fontSize: '11px', padding: '2px 8px' }}>
                    Inheriting Role Baseline
                  </span>
                )}
              </div>
              <p style={{ fontSize: '13px', color: 'var(--ink-2)', marginTop: '4px', maxWidth: '650px' }}>
                {userHasCustomOverrides
                  ? `Customized permissions specifically for ${selectedUser.firstName} ${selectedUser.lastName}. These settings override the "${activeRole.name}" baseline.`
                  : `Currently inheriting baseline permissions from "${activeRole.name}". Saving changes will establish a custom override for ${selectedUser.firstName}.`}
              </p>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600 }}>{activeRole.name}</h3>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                  ({activeRole.key})
                </span>
                {activeRole.isSystem && (
                  <span className="chip" style={{ fontSize: '10px', padding: '1px 7px' }}>
                    System Role
                  </span>
                )}
                <span className="chip" style={{ fontSize: '11px', padding: '2px 8px' }}>
                  {activeRoleUsersCount} {activeRoleUsersCount === 1 ? 'user assigned' : 'users assigned'}
                </span>
                {activeRole.key !== 'SUPER_ADMIN' && (
                  <span className="chip" style={{ fontSize: '10px', padding: '1px 7px' }}>
                    Shared Role Baseline Policy
                  </span>
                )}
              </div>
              <p style={{ fontSize: '13px', color: 'var(--ink-2)', marginTop: '4px', maxWidth: '650px' }}>
                {activeRole.description}
              </p>
            </div>
          )}

          {activeRole.key !== 'SUPER_ADMIN' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {selectedUser && userHasCustomOverrides && (
                <button
                  type="button"
                  className="btn btn-sec"
                  onClick={handleRevertUserToBaseline}
                  title="Remove custom overrides and revert to role baseline"
                >
                  <UndoIcon size={14} />
                  <span>Revert to Baseline</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-sec"
                onClick={handleResetPermissions}
                title={selectedUser ? 'Reset to role baseline' : 'Reset to default permissions'}
              >
                <UndoIcon size={14} />
                <span>Reset</span>
              </button>
              <button className="btn btn-pri" onClick={handleSavePermissions}>
                <SaveIcon size={14} />
                <span>{selectedUser ? 'Save for User' : 'Save'}</span>
              </button>
            </div>
          )}
        </div>

        {/* User Scope / Searchable Dropdown Selector for Workspace Admin, Client/Creator, and Custom Roles */}
        {activeRole.key !== 'SUPER_ADMIN' && (
          <div
            style={{
              marginTop: '16px',
              paddingTop: '14px',
              borderTop: '1px solid var(--line)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UsersIcon size={15} style={{ color: 'var(--ink-2)' }} />
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--ink)' }}>
                Target User / Policy:
              </span>
              <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>
                Select a particular user ({roleUsers.length} available) to configure individual overrides, or edit the shared role baseline:
              </span>
            </div>

            {/* Dropdown with Search Input */}
            <div ref={dropdownRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '34px',
                  padding: '0 12px',
                  background: 'var(--paper)',
                  border: '1px solid var(--line-2)',
                  borderRadius: 'var(--r-sm)',
                  color: 'var(--ink)',
                  fontSize: '12.5px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                }}
              >
                <UsersIcon size={14} style={{ color: 'var(--ink-2)' }} />
                <span style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedUser
                    ? `${selectedUser.firstName} ${selectedUser.lastName}`
                    : `All ${activeRole.name} Users (Baseline)`}
                </span>
                {selectedUser && userHasCustomOverrides && (
                  <span
                    style={{
                      fontSize: '9px',
                      padding: '1px 5px',
                      borderRadius: '4px',
                      background: 'rgba(59, 130, 246, 0.12)',
                      color: 'var(--blue, #3b82f6)',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    Custom
                  </span>
                )}
                <ChevronDownIcon size={12} style={{ color: 'var(--ink-3)', marginLeft: '4px' }} />
              </button>

              {userDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    right: 0,
                    width: '320px',
                    background: 'var(--paper)',
                    border: '1px solid var(--line-2)',
                    borderRadius: 'var(--r-md)',
                    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.16)',
                    zIndex: 120,
                    overflow: 'hidden',
                  }}
                >
                  {/* Search Input Box */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderBottom: '1px solid var(--line)',
                      background: 'var(--bg)',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <SearchIcon
                      size={13}
                      style={{
                        position: 'absolute',
                        left: '18px',
                        color: 'var(--ink-3)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      placeholder={`Search ${activeRole.name} users...`}
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      autoFocus
                      style={{
                        width: '100%',
                        height: '30px',
                        paddingLeft: '28px',
                        paddingRight: '8px',
                        fontSize: '12px',
                        borderRadius: 'var(--r-sm)',
                        border: '1px solid var(--line)',
                        background: 'var(--paper)',
                        color: 'var(--ink)',
                        outline: 'none',
                      }}
                    />
                  </div>

                  {/* Dropdown Options */}
                  <div style={{ maxHeight: '240px', overflowY: 'auto', padding: '4px' }}>
                    {/* Role Baseline Option */}
                    <div
                      onClick={() => handleSelectUser(null)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--r-sm)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: selectedUserId === null ? 'var(--sunken)' : 'transparent',
                        transition: 'background 0.1s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (selectedUserId !== null) e.currentTarget.style.background = 'var(--sunken)';
                      }}
                      onMouseLeave={(e) => {
                        if (selectedUserId !== null) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--ink)' }}>
                          All {activeRole.name} Users
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '1px' }}>
                          Shared role baseline policy ({roleUsers.length} users)
                        </div>
                      </div>
                      {selectedUserId === null && (
                        <span style={{ fontSize: '12px', color: 'var(--blue, #3b82f6)', fontWeight: 700 }}>✓</span>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        color: 'var(--ink-3)',
                        padding: '8px 10px 4px',
                        letterSpacing: '0.04em',
                      }}
                    >
                      Individual Users ({filteredRoleUsers.length})
                    </div>

                    {filteredRoleUsers.map((u) => {
                      const isSelected = selectedUserId === u.id;
                      const hasCustom = db.hasUserCustomPermissions(u.id);

                      return (
                        <div
                          key={u.id}
                          onClick={() => handleSelectUser(u.id)}
                          style={{
                            padding: '7px 10px',
                            borderRadius: 'var(--r-sm)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: isSelected ? 'var(--sunken)' : 'transparent',
                            transition: 'background 0.1s ease',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) e.currentTarget.style.background = 'var(--sunken)';
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                background: hasCustom ? 'var(--blue, #3b82f6)' : 'var(--line-2)',
                                color: hasCustom ? '#ffffff' : 'var(--ink-2)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '10px',
                                fontWeight: 700,
                                flexShrink: 0,
                              }}
                            >
                              {u.firstName?.[0] || 'U'}
                            </div>
                            <div style={{ overflow: 'hidden' }}>
                              <div
                                style={{
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  color: 'var(--ink)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {u.firstName} {u.lastName}
                              </div>
                              <div
                                style={{
                                  fontSize: '11px',
                                  color: 'var(--ink-3)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {u.email}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: '6px' }}>
                            {hasCustom && (
                              <span
                                style={{
                                  fontSize: '9px',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  background: 'rgba(59, 130, 246, 0.12)',
                                  color: 'var(--blue, #3b82f6)',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                }}
                              >
                                Custom
                              </span>
                            )}
                            {isSelected && (
                              <span style={{ fontSize: '12px', color: 'var(--blue, #3b82f6)', fontWeight: 700 }}>✓</span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {filteredRoleUsers.length === 0 && (
                      <div style={{ padding: '12px 10px', textAlign: 'center', fontSize: '12px', color: 'var(--ink-3)' }}>
                        No users match "{userSearchQuery}"
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Permission Matrix */}
      <PermissionMatrix
        permissions={permissions}
        readOnly={activeRole.key === 'SUPER_ADMIN'}
        onChange={setPermissions}
      />

      {activeRole.key === 'SUPER_ADMIN' && (
        <div className="note g" style={{ marginTop: '16px' }}>
          <ShieldIcon size={14} />
          <span>Super Administrator has root unrestricted access across all permissions and systems by design.</span>
        </div>
      )}

      {/* CREATE ROLE MODAL */}
      <Modal
        isOpen={createRoleModalOpen}
        onClose={() => setCreateRoleModalOpen(false)}
        maxWidth="780px"
      >
        <form onSubmit={handleCreateRole}>
          <div className="mhead">
            <h3>Create Custom Workspace Role</h3>
            <p>Define role identity and configure modular permissions inline.</p>
          </div>
          <div className="mbody" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
            <div className="auth-form-group">
              <label>Role Name</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  required
                  placeholder="Enter Your Role"
                  value={newRoleData.name}
                  onChange={(e) => setNewRoleData({ ...newRoleData, name: e.target.value })}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <label>Role Key (Identifier)</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  required
                  placeholder="Enter Role Key"
                  className="mono"
                  value={newRoleData.key}
                  onChange={(e) => setNewRoleData({ ...newRoleData, key: e.target.value })}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <label>Description</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  required
                  placeholder="Describe the responsibilities of this role"
                  value={newRoleData.description}
                  onChange={(e) => setNewRoleData({ ...newRoleData, description: e.target.value })}
                />
              </div>
            </div>

            {/* Inline Permission Matrix */}
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--line)', paddingTop: '16px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontWeight: 600, fontSize: '13px', color: 'var(--ink)' }}>
                  Initial Role Permissions
                </label>
                <p style={{ fontSize: '12px', color: 'var(--ink-2)', margin: '2px 0 0' }}>
                  Customize the initial permission matrix for this role before creation.
                </p>
              </div>
              <PermissionMatrix
                permissions={newRolePermissions}
                onChange={setNewRolePermissions}
              />
            </div>
          </div>
          <div className="mfoot">
            <button
              type="button"
              className="btn btn-sec"
              onClick={() => setCreateRoleModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-pri">
              Create Role
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
