import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usersApi } from '../../services/api/usersApi';
import { SafeUser, UserStatus } from '../../types/auth';
import { StatusBadge } from '../../components/common/StatusBadge';
import { RoleBadge } from '../../components/common/RoleBadge';
import { Modal } from '../../components/common/Modal';
import { UserActivityModal } from '../../components/common/UserActivityModal';
import { useStore } from '../../state/store';
import { SearchIcon, PlusIcon, LockIcon, EyeIcon } from '../../components/icons';

export const AdminUsersPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useStore();

  const [users, setUsers] = useState<SafeUser[]>([]);
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [resetPwUser, setResetPwUser] = useState<SafeUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [activityUser, setActivityUser] = useState<SafeUser | null>(null);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    jobTitle: '3D Artist',
    password: '',
  });

  const loadUsers = async () => {
    if (!currentUser) return;
    try {
      const res = await usersApi.listUsers(currentUser, { search });
      setUsers(res.users);
    } catch (err: any) {
      showToast(err.message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [search]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await usersApi.createUser(currentUser, {
        ...formData,
        roleType: 'USER',
        organizationName: currentUser.organizationName || 'Super Major Studios',
        status: 'ACTIVE',
      });
      showToast('Team member added');
      setCreateModalOpen(false);
      setFormData({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        jobTitle: '3D Artist',
        password: '',
      });
      loadUsers();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const handleStatusToggle = async (user: SafeUser) => {
    if (!currentUser) return;
    const nextStatus: UserStatus = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await usersApi.setUserStatus(currentUser, user.id, nextStatus);
      showToast(`User status set to ${nextStatus}`);
      loadUsers();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const handleResetPassword = async () => {
    if (!currentUser || !resetPwUser || !newPassword) return;
    try {
      await usersApi.resetUserPassword(currentUser, resetPwUser.id, newPassword);
      showToast(`Password reset for ${resetPwUser.email}`);
      setResetPwUser(null);
      setNewPassword('');
      loadUsers();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  return (
    <div className="admin-content-scroll">
      <div className="phead" style={{ marginBottom: '20px' }}>
        <div>
          <h1>Assigned Creators &amp; Team Members</h1>
          <div className="sub">Manage operational access to 3D models and studio workspaces</div>
        </div>
        <div className="sp" />
        <button className="btn btn-pri" onClick={() => setCreateModalOpen(true)}>
          <PlusIcon size={14} />
          <span>Add Team Member</span>
        </button>
      </div>

      <div className="data-table-container">
        <div className="data-table-header">
          <div className="app-nav-search" style={{ maxWidth: '280px' }}>
            <SearchIcon size={14} />
            <input
              type="search"
              placeholder="Search team members…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ fontSize: '12px', color: 'var(--ink-3)' }}>
            Showing <b>{users.length}</b> assigned accounts
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Username</th>
                <th>Role</th>
                <th>Job Title</th>
                <th>Status</th>
                <th>Presence</th>
                <th>Login</th>
                <th>Logout</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="user-avatar-circle" style={{ background: 'var(--sunken)', color: 'var(--ink)' }}>
                        {user.firstName[0]}
                        {user.lastName[0]}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {user.firstName} {user.lastName}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{user.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="mono" style={{ fontSize: '12px' }}>{user.username || '—'}</span>
                  </td>
                  <td>
                    <RoleBadge role={user.roleType} />
                  </td>
                  <td>
                    <span style={{ fontSize: '12px' }}>{user.jobTitle || 'Creator'}</span>
                  </td>
                  <td>
                    <StatusBadge status={user.status} />
                  </td>
                  <td>
                    <span
                      className="badge-status"
                      style={{
                        background: user.onlineStatus === 'ONLINE' ? 'var(--green-bg)' : 'var(--sunken)',
                        color: user.onlineStatus === 'ONLINE' ? 'var(--green)' : 'var(--ink-3)',
                      }}
                    >
                      <span className="dot" style={{ background: user.onlineStatus === 'ONLINE' ? 'var(--green)' : 'var(--ink-3)' }} />
                      {user.onlineStatus === 'ONLINE' ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </td>
                  <td>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                      {user.lastLoginAt || 'Never'}
                    </span>
                  </td>
                  <td>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                      {user.lastLogoutAt || '—'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-sec"
                        style={{ height: '26px', padding: '0 8px', fontSize: '11px' }}
                        title="View activity & published URL history"
                        onClick={() => setActivityUser(user)}
                      >
                        <EyeIcon size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sec"
                        style={{ height: '26px', padding: '0 8px', fontSize: '11px' }}
                        title="Reset Password"
                        onClick={() => setResetPwUser(user)}
                      >
                        <LockIcon size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sec"
                        style={{
                          height: '26px',
                          padding: '0 8px',
                          fontSize: '11px',
                          color: user.status === 'ACTIVE' ? 'var(--red)' : 'var(--green)',
                        }}
                        onClick={() => handleStatusToggle(user)}
                      >
                        {user.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE MODAL */}
      <Modal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)}>
        <form onSubmit={handleCreateSubmit}>
          <div className="mhead">
            <h3>Add Workspace Team Member</h3>
          </div>
          <div className="mbody">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="auth-form-group">
                <label>First Name</label>
                <div className="auth-input-wrapper">
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  />
                </div>
              </div>
              <div className="auth-form-group">
                <label>Last Name</label>
                <div className="auth-input-wrapper">
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="auth-form-group">
              <label>Work Email</label>
              <div className="auth-input-wrapper">
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <label>Job Title</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  value={formData.jobTitle}
                  onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <label>Temporary Password</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  required
                  placeholder="e.g. Creator@2026"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div className="mfoot">
            <button type="button" className="btn btn-sec" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-pri">
              Add Member
            </button>
          </div>
        </form>
      </Modal>

      {/* RESET PASSWORD MODAL */}
      {resetPwUser && (
        <Modal isOpen={Boolean(resetPwUser)} onClose={() => setResetPwUser(null)}>
          <div className="mhead">
            <h3>Reset Password: {resetPwUser.email}</h3>
          </div>
          <div className="mbody">
            <div className="auth-form-group">
              <label>New Password</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
          </div>
          <div className="mfoot">
            <button type="button" className="btn btn-sec" onClick={() => setResetPwUser(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-pri"
              disabled={!newPassword}
              onClick={handleResetPassword}
            >
              Update Password
            </button>
          </div>
        </Modal>
      )}

      {/* USER ACTIVITY: login status + Published URL history (read-only for Admin) */}
      {activityUser && (
        <UserActivityModal
          user={activityUser}
          canManageVisits={false}
          onClose={() => setActivityUser(null)}
        />
      )}
    </div>
  );
};
