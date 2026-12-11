import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../services/db/database';
import { useStore } from '../../state/store';
import {
  UsersIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  PlusIcon,
  ChartIcon,
  SettingsIcon,
  BoxIcon,
  ArchiveIcon,
  ShieldIcon,
  FolderIcon,
  GridIcon,
} from '../../components/icons';
import { WorkspaceInvitationsCard } from '../../components/common/WorkspaceInvitationsCard';

export const SuperAdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { projects = [], models = [], getAllModels, showToast } = useStore();
  const allModels = models.length > 0 ? models : getAllModels ? getAllModels() : [];
  
  const users = db.getUsers();
  const logs = db.getAuditLogs();
  const sessions = db.getSessions();
  const settings = db.getSettings();
  const organizations = db.getOrganizations();
  const membersOf = (org: { id: string; name: string }) =>
    users.filter((u) => (u.organizationId ? u.organizationId === org.id : u.organizationName === org.name));

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.status === 'ACTIVE').length;
  const totalSuperAdmins = users.filter((u) => u.roleType === 'SUPER_ADMIN').length;
  const totalAdmins = users.filter((u) => u.roleType === 'ADMIN').length;
  const totalClients = users.filter((u) => u.roleType === 'USER').length;
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const failedLogins = logs.filter((l) => l.action === 'LOGIN_FAILED' && new Date(l.timestamp).getTime() >= dayAgo).length;
  const now = Date.now();
  const activeSessions = sessions.filter((s) => !s.expiresAt || new Date(s.expiresAt).getTime() > now).length;
  const lockedOrSuspended = users.filter((u) => u.status === 'LOCKED' || u.status === 'SUSPENDED').length;
  const pendingVerification = users.filter((u) => u.status === 'PENDING_VERIFICATION').length;
  const mfaEnforcedUsers = users.filter((u) => u.mfaEnabled).length;
  const mfaPct = Math.round((mfaEnforcedUsers / (totalUsers || 1)) * 100);

  // New accounts per month, last six months.
  const signupMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    return {
      key,
      label: d.toLocaleString(undefined, { month: 'short' }),
      count: users.filter((u) => {
        const c = new Date(u.createdAt);
        return `${c.getFullYear()}-${c.getMonth()}` === key;
      }).length,
    };
  });
  const maxSignups = Math.max(1, ...signupMonths.map((m) => m.count));

  const kpis = [
    { label: 'Total Platform Users', value: totalUsers, sub: `${activeUsers} active accounts`, color: 'slate', icon: <UsersIcon size={16} />, link: '/super-admin/users' },
    { label: 'Workspace Admins', value: totalAdmins + totalSuperAdmins, sub: `${totalSuperAdmins} super admins, ${totalAdmins} leads`, color: 'purple', icon: <ShieldIcon size={16} />, link: '/super-admin/admins' },
    { label: 'Workspaces', value: organizations.length, sub: 'Client organizations', color: 'blue', icon: <FolderIcon size={16} />, link: '/super-admin/users' },
    { label: '3D Assets Hosted', value: allModels.length, sub: 'Interactive GLB models', color: 'ochre', icon: <BoxIcon size={16} />, link: '/projects' },
    { label: 'Active Sessions', value: activeSessions, sub: 'Signed-in devices', color: 'moss', icon: <ChartIcon size={16} />, link: '/super-admin/audit-logs' },
    { label: 'Failed Logins (24h)', value: failedLogins, sub: failedLogins === 0 ? 'Optimal security' : 'Security alerts', color: failedLogins > 0 ? 'clay' : 'moss', icon: <AlertTriangleIcon size={16} />, link: '/super-admin/audit-logs' },
  ];

  const quickLinks = [
    { title: 'User Directory', desc: 'Manage user profiles, email verifications & MFA reset', icon: <UsersIcon size={18} />, path: '/super-admin/users', color: 'var(--blue)' },
    { title: 'Admin Governance', desc: 'Promote admins, manage operational roles & permissions', icon: <ShieldIcon size={18} />, path: '/super-admin/admins', color: 'var(--purple)' },
    { title: 'RBAC Matrix', desc: 'Granular view/edit/delete capability mappings', icon: <ArchiveIcon size={18} />, path: '/super-admin/roles', color: 'var(--moss)' },
    { title: 'Security Audit Logs', desc: 'Real-time event stream & session termination', icon: <ChartIcon size={18} />, path: '/super-admin/audit-logs', color: 'var(--clay)' },
    { title: 'Global Settings', desc: 'Configure session timeout, MFA policy & S3 bucket', icon: <SettingsIcon size={18} />, path: '/super-admin/settings', color: 'var(--slate)' },
    { title: '3D Studio Workspace', desc: 'Access all 3D projects, PBR textures & models', icon: <BoxIcon size={18} />, path: '/projects', color: 'var(--ochre)' },
  ];

  return (
    <div className="admin-content-scroll">
      {/* Header */}
      <div className="phead" style={{ marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="chip" style={{ background: 'var(--purple-bg)', color: 'var(--purple)', fontWeight: 600, fontSize: '11px' }}>
              GLOBAL OWNER
            </span>
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 600 }}>Super Admin Platform Dashboard</h1>
          <div className="sub">Platform-wide tenant governance, security telemetry, and global infrastructure health</div>
        </div>
        <div className="sp" />
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link to="/super-admin/users" className="btn btn-sec">
            <UsersIcon size={14} />
            {/* <span>Manage Users</span> */}
          </Link>
          <Link to="/super-admin/settings" className="btn btn-sec">
            <SettingsIcon size={14} />
            {/* <span>Global Settings</span> */}
          </Link>
          <Link to="/projects" className="btn btn-pri">
            <BoxIcon size={14} />
            {/* <span>3D Studio</span> */}
          </Link>
        </div>
      </div>

      {/* Pending Workspace Invitations */}
      <WorkspaceInvitationsCard />

      {/* KPI Tiles */}
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: '24px' }}>
        {kpis.map((kpi, idx) => {
          const fg = `var(--${kpi.color})`;
          const bg = `var(--${kpi.color}-bg)`;
          return (
            <Link
              key={idx}
              to={kpi.link}
              className="tile"
              style={{ textDecoration: 'none', color: 'inherit', cursor: 'pointer', transition: 'transform 0.15s ease, box-shadow 0.15s ease' }}
            >
              <div className="ti" style={{ background: bg, color: fg }}>
                {kpi.icon}
              </div>
              <div className="k">{kpi.label}</div>
              <div className="v">{kpi.value}</div>
              <div className="m">{kpi.sub}</div>
            </Link>
          );
        })}
      </div>

      {/* Quick Governance Navigation Cards */}
      <div style={{ marginBottom: '24px' }}>
        <div className="sechead" style={{ marginBottom: '12px' }}>
          <h2>Platform Governance Hub</h2>
          <div className="sp" />
          <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>Granular controls &amp; system modules</span>
        </div>
        <div className="grid g3" style={{ gap: '14px' }}>
          {quickLinks.map((item, idx) => (
            <Link
              key={idx}
              to={item.path}
              className="card"
              style={{
                padding: '16px 18px',
                textDecoration: 'none',
                color: 'inherit',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '14px',
                transition: 'border-color 0.15s ease, background 0.15s ease',
              }}
            >
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '9px',
                  background: 'var(--sunken)',
                  color: item.color,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                {item.icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--ink)' }}>{item.title}</h3>
                  <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>&rarr;</span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginTop: '3px', lineHeight: 1.4 }}>
                  {item.desc}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Accounts & security, from the platform's own records */}
      <div className="grid g3" style={{ gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginBottom: '24px' }}>
        <div className="chart-card">
          <div className="chart-card-head">
            <div>
              <h3>New accounts</h3>
              <div className="hint">Accounts created per month, last six months</div>
            </div>
          </div>
          <div
            role="img"
            aria-label={signupMonths.map((m) => `${m.label}: ${m.count}`).join(', ')}
            style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', height: '140px', marginTop: '14px' }}
          >
            {signupMonths.map((m) => (
              <div key={m.key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%' }}>
                <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end' }}>
                  <div
                    title={`${m.count} new account${m.count === 1 ? '' : 's'}`}
                    style={{
                      width: '100%',
                      height: `${(m.count / maxSignups) * 100}%`,
                      minHeight: m.count > 0 ? '4px' : '0',
                      background: 'var(--accent, #C05621)',
                      borderRadius: '4px 4px 0 0',
                    }}
                  />
                </div>
                <span className="mono" style={{ fontSize: '11px', fontWeight: 600 }}>{m.count}</span>
                <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{m.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card-head">
            <div>
              <h3>Account security</h3>
              <div className="hint">2FA use and accounts needing attention</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span>Accounts with 2FA</span>
                <span className="mono" style={{ fontSize: '11px' }}>
                  {mfaPct}% ({mfaEnforcedUsers}/{totalUsers})
                </span>
              </div>
              <div className="bar"><i style={{ width: `${mfaPct}%`, background: 'var(--purple)' }} /></div>
            </div>
            {[
              { label: 'Failed sign-ins (last 24 h)', value: failedLogins },
              { label: 'Locked or suspended accounts', value: lockedOrSuspended },
              { label: 'Waiting for email verification', value: pendingVerification },
            ].map((row) => (
              <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span>{row.label}</span>
                <span className="mono" style={{ fontWeight: 600, color: row.value > 0 ? 'var(--clay, #B23B2E)' : 'var(--ink-2)' }}>
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tenant Workspaces Overview Table */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div className="sechead" style={{ marginBottom: '14px' }}>
          <div>
            <h2 style={{ fontSize: '15px' }}>Workspaces</h2>
            <div className="hint">Client organizations and their members</div>
          </div>
          <div className="sp" />
          <Link to="/super-admin/users" className="btn btn-sec" style={{ height: '28px', fontSize: '12px' }}>
            <span>Manage All Users</span>
          </Link>
        </div>

        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Plan</th>
                <th>Admins</th>
                <th>Users</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((org) => (
                <tr key={org.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          background: 'var(--sunken)',
                          color: 'var(--ink)',
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 700,
                          fontSize: '11px',
                        }}
                      >
                        {org.name[0]}
                      </div>
                      <span style={{ fontWeight: 600 }}>{org.name}</span>
                    </div>
                  </td>
                  <td>{org.plan || '—'}</td>
                  <td>{membersOf(org).filter((u) => u.roleType === 'ADMIN').length}</td>
                  <td>{membersOf(org).filter((u) => u.roleType === 'USER').length}</td>
                  <td className="mono" style={{ fontSize: '12px' }}>
                    {org.createdAt ? new Date(org.createdAt).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Security Activity Stream */}
      <div className="sechead" style={{ marginBottom: '14px' }}>
        <h2>Security &amp; Audit Trail</h2>
        <div className="sp" />
        <Link to="/super-admin/audit-logs" className="auth-link" style={{ fontSize: '12px' }}>
          View full audit log &rarr;
        </Link>
      </div>

      <div className="act" style={{ marginBottom: '24px' }}>
        {logs.slice(0, 6).map((log) => (
          <div key={log.id} className="actrow">
            <span
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '7px',
                background: log.status === 'SUCCESS' ? 'var(--green-bg)' : log.status === 'WARNING' ? 'var(--yellow-bg)' : 'var(--red-bg)',
                color: log.status === 'SUCCESS' ? 'var(--green)' : log.status === 'WARNING' ? 'var(--yellow)' : 'var(--red)',
                display: 'grid',
                placeItems: 'center',
                flex: '0 0 auto',
              }}
            >
              {log.status === 'SUCCESS' ? <CheckCircleIcon size={13} /> : <AlertTriangleIcon size={13} />}
            </span>
            <div style={{ flex: 1 }}>
              <span style={{ fontWeight: 600 }}>{log.action}</span>
              <span style={{ color: 'var(--ink-2)', marginLeft: '8px' }}>{log.details}</span>
            </div>
            <span className="who mono" style={{ fontSize: '11px' }}>{log.ip}</span>
            <span className="who">— {log.userName}</span>
            <span className="t mono">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

