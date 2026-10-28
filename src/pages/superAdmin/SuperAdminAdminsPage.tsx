import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/db/database';
import { SafeUser } from '../../types/auth';
import { RoleBadge } from '../../components/common/RoleBadge';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { useStore } from '../../state/store';
import { usersApi } from '../../services/api/usersApi';
import { PlusIcon, ShieldIcon, CheckCircleIcon, UsersIcon, EyeIcon, EyeOffIcon, CopyIcon } from '../../components/icons';

export const SuperAdminAdminsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useStore();
  const [createAdminModalOpen, setCreateAdminModalOpen] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [showAllPasswords, setShowAllPasswords] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    organizationName: 'Super Major HQ',
    jobTitle: 'Workspace Administrator',
    password: '',
  });

  const users = db.getUsers();
  const admins = users.filter((u) => u.roleType === 'SUPER_ADMIN' || u.roleType === 'ADMIN');

  const togglePasswordVisibility = (userId: string) => {
    setVisiblePasswords((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  const toggleShowAllPasswords = () => {
    const next = !showAllPasswords;
    setShowAllPasswords(next);
    if (next) {
      const all: Record<string, boolean> = {};
      admins.forEach((u) => { all[u.id] = true; });
      setVisiblePasswords(all);
    } else {
      setVisiblePasswords({});
    }
  };

  const copyPassword = (password?: string) => {
    if (!password) {
      showToast('No password available to copy');
      return;
    }
    navigator.clipboard?.writeText(password);
    showToast('Password copied to clipboard');
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await usersApi.createUser(currentUser, {
        ...formData,
        roleType: 'ADMIN',
        status: 'ACTIVE',
      });
      showToast('New Administrator provisioned');
      setCreateAdminModalOpen(false);
      setFormData({
        firstName: '',
        lastName: '',
        email: '',
        organizationName: 'Super Major HQ',
        jobTitle: 'Workspace Administrator',
        password: '',
      });
    } catch (err: any) {
      showToast(err.message);
    }
  };

  return (
    <div className="admin-content-scroll">
      <div className="phead" style={{ marginBottom: '20px' }}>
        <div>
          <h1>Administrator Management</h1>
          <div className="sub">Privileged operational roles and system governance teams</div>
        </div>
        <div className="sp" />
        <button className="btn btn-pri" onClick={() => setCreateAdminModalOpen(true)}>
          <PlusIcon size={14} />
          <span>Provision Admin</span>
        </button>
      </div>

      <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: '24px' }}>
        <div className="tile">
          <div className="ti" style={{ background: 'var(--purple-bg)', color: 'var(--purple)' }}>
            <ShieldIcon size={16} />
          </div>
          <div className="k">Super Admins</div>
          <div className="v">{users.filter((u) => u.roleType === 'SUPER_ADMIN').length}</div>
          <div className="m">Root system governance</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--blue-bg)', color: 'var(--blue)' }}>
            <UsersIcon size={16} />
          </div>
          <div className="k">Workspace Admins</div>
          <div className="v">{users.filter((u) => u.roleType === 'ADMIN').length}</div>
          <div className="m">Operational workspace leads</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>
            <CheckCircleIcon size={16} />
          </div>
          <div className="k">MFA Enforced</div>
          <div className="v">100%</div>
          <div className="m">Hardware or TOTP required</div>
        </div>
      </div>

      <div className="data-table-container">
        <div className="data-table-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600 }}>Active Administrators</h3>
            <button
              type="button"
              className="btn btn-sec"
              style={{ height: '28px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              onClick={toggleShowAllPasswords}
            >
              {showAllPasswords ? <EyeOffIcon size={12} /> : <EyeIcon size={12} />}
              <span>{showAllPasswords ? 'Hide All Passwords' : 'Show All Passwords'}</span>
            </button>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>{admins.length} Total</span>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Privilege Level</th>
                <th>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span>Password</span>
                    <button
                      type="button"
                      className="btn btn-gh"
                      style={{ padding: '2px 4px', height: 'auto', fontSize: '10px', color: 'var(--ink-3)' }}
                      title={showAllPasswords ? 'Hide all passwords' : 'Show all passwords'}
                      onClick={toggleShowAllPasswords}
                    >
                      {showAllPasswords ? <EyeOffIcon size={12} /> : <EyeIcon size={12} />}
                    </button>
                  </div>
                </th>
                <th>Organization</th>
                <th>Status</th>
                <th>Last Active</th>
                <th style={{ textAlign: 'right' }}>Security Scope</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((adm) => (
                <tr key={adm.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="user-avatar-circle" style={{ background: 'var(--ink)', color: '#fff' }}>
                        {adm.firstName[0]}
                        {adm.lastName[0]}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {adm.firstName} {adm.lastName}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{adm.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <RoleBadge role={adm.roleType} />
                  </td>
                  <td>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: visiblePasswords[adm.id] ? '12px' : '13px',
                          letterSpacing: visiblePasswords[adm.id] ? 'normal' : '2px',
                          fontWeight: visiblePasswords[adm.id] ? 600 : 700,
                          color: visiblePasswords[adm.id] ? 'var(--ink)' : 'var(--ink-3)',
                          minWidth: '70px',
                        }}
                      >
                        {visiblePasswords[adm.id] ? (adm.plainPassword || '—') : '••••••••'}
                      </span>
                      {adm.plainPassword && (
                        <>
                          <button
                            type="button"
                            className="btn btn-gh"
                            style={{ padding: '3px', height: '22px', width: '22px', borderRadius: '4px', color: 'var(--ink-3)' }}
                            title={visiblePasswords[adm.id] ? 'Hide password' : 'View password'}
                            onClick={() => togglePasswordVisibility(adm.id)}
                          >
                            {visiblePasswords[adm.id] ? <EyeOffIcon size={12} /> : <EyeIcon size={12} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-gh"
                            style={{ padding: '3px', height: '22px', width: '22px', borderRadius: '4px', color: 'var(--ink-3)' }}
                            title="Copy password"
                            onClick={() => copyPassword(adm.plainPassword)}
                          >
                            <CopyIcon size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td>{adm.organizationName || 'Super Major'}</td>
                  <td>
                    <StatusBadge status={adm.status} />
                  </td>
                  <td>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                      {adm.lastLoginAt || 'Never'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="chip" style={{ fontSize: '10px' }}>
                      {adm.roleType === 'SUPER_ADMIN' ? 'Global Unrestricted' : 'Workspace Scoped'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE ADMIN MODAL */}
      <Modal isOpen={createAdminModalOpen} onClose={() => setCreateAdminModalOpen(false)}>
        <form onSubmit={handleCreateAdmin}>
          <div className="mhead">
            <h3>Provision New Workspace Administrator</h3>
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
              <label>Temporary Password</label>
              <div className="auth-input-wrapper">
                <input
                  type="text"
                  required
                  placeholder="e.g. AdminPass@2026"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div className="mfoot">
            <button type="button" className="btn btn-sec" onClick={() => setCreateAdminModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-pri">
              Provision Admin
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
