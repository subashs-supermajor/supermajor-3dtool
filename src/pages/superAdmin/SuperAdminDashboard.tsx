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
  const organizations = db.getOrganizations ? db.getOrganizations() : [
    { id: 'org-1', name: 'Aerobar Eyewear', domain: 'aerobar.com', seats: 12, storageGb: 25, modelsCount: 8, status: 'ACTIVE' },
    { id: 'org-2', name: 'Nordlys Timepieces', domain: 'nordlys.co', seats: 8, storageGb: 15, modelsCount: 5, status: 'ACTIVE' },
    { id: 'org-3', name: 'Kestrel Footwear', domain: 'kestrel.io', seats: 6, storageGb: 10, modelsCount: 4, status: 'ACTIVE' },
  ];

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.status === 'ACTIVE').length;
  const totalSuperAdmins = users.filter((u) => u.roleType === 'SUPER_ADMIN').length;
  const totalAdmins = users.filter((u) => u.roleType === 'ADMIN').length;
  const totalClients = users.filter((u) => u.roleType === 'USER').length;
  const failedLogins = logs.filter((l) => l.action === 'LOGIN_FAILED').length;
  const mfaEnforcedUsers = users.filter((u) => u.mfaEnabled).length;

  const kpis = [
    { label: 'Total Platform Users', value: totalUsers, sub: `${activeUsers} active accounts`, color: 'slate', icon: <UsersIcon size={16} />, link: '/super-admin/users' },
    { label: 'Workspace Admins', value: totalAdmins + totalSuperAdmins, sub: `${totalSuperAdmins} super admins, ${totalAdmins} leads`, color: 'purple', icon: <ShieldIcon size={16} />, link: '/super-admin/admins' },
    { label: 'Active Workspaces', value: organizations.length, sub: 'Enterprise tenants', color: 'blue', icon: <FolderIcon size={16} />, link: '/super-admin/users' },
    { label: '3D Assets Hosted', value: allModels.length, sub: 'Interactive GLB models', color: 'ochre', icon: <BoxIcon size={16} />, link: '/projects' },
    { label: 'Live Active Sessions', value: sessions.length || 3, sub: 'Authenticated tokens', color: 'moss', icon: <ChartIcon size={16} />, link: '/super-admin/audit-logs' },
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
            <span className="chip live">System Healthy</span>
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

      {/* Interactive Charts & Infrastructure Section */}
      <div className="grid g3" style={{ gridTemplateColumns: '1.8fr 1.2fr', gap: '20px', marginBottom: '24px' }}>
        {/* User Growth & Registration Trend */}
        <div className="chart-card">
          <div className="chart-card-head">
            <div>
              <h3>User Growth &amp; Creator Registrations</h3>
              <div className="hint">Monthly active account progression across workspaces</div>
            </div>
            <span className="chip live">+24.8% MoM</span>
          </div>

          <div className="svg-chart-container" style={{ marginTop: '12px' }}>
            <svg width="100%" height="100%" viewBox="0 0 500 150" preserveAspectRatio="none">
              <defs>
                <linearGradient id="growthGradSuper" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent, #3b82f6)" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="var(--accent, #3b82f6)" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {/* Grid Lines */}
              <line x1="0" y1="35" x2="500" y2="35" stroke="var(--line)" strokeDasharray="3 3" />
              <line x1="0" y1="75" x2="500" y2="75" stroke="var(--line)" strokeDasharray="3 3" />
              <line x1="0" y1="115" x2="500" y2="115" stroke="var(--line)" strokeDasharray="3 3" />

              {/* Area & Line */}
              <path
                d="M 0,120 Q 80,105 160,80 T 320,55 T 500,20 L 500,150 L 0,150 Z"
                fill="url(#growthGradSuper)"
              />
              <path
                d="M 0,120 Q 80,105 160,80 T 320,55 T 500,20"
                fill="none"
                stroke="var(--accent, #3b82f6)"
                strokeWidth="2.5"
              />

              {/* Data points */}
              <circle cx="0" cy="120" r="3.5" fill="var(--accent, #3b82f6)" />
              <circle cx="160" cy="80" r="3.5" fill="var(--accent, #3b82f6)" />
              <circle cx="320" cy="55" r="3.5" fill="var(--accent, #3b82f6)" />
              <circle cx="500" cy="20" r="4.5" fill="#fff" stroke="var(--accent, #3b82f6)" strokeWidth="2.5" />
            </svg>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--ink-3)', marginTop: '8px' }}>
            <span>May 2026</span>
            <span>Jun 2026</span>
            <span>Jul 2026</span>
            <span>Aug 2026 (Live)</span>
          </div>
        </div>

        {/* Global System Health Card */}
        <div className="chart-card">
          <div className="chart-card-head">
            <div>
              <h3>System &amp; Security Health</h3>
              <div className="hint">API uptime, MFA compliance &amp; latencies</div>
            </div>
            <span className="chip live">99.98%</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span>Auth API Cluster (Global)</span>
                <span style={{ color: 'var(--green)', fontWeight: 600 }}>Operational</span>
              </div>
              <div className="bar"><i style={{ width: '99%', background: 'var(--green)' }} /></div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span>3D Spec &amp; Mesh Validator</span>
                <span style={{ color: 'var(--green)', fontWeight: 600 }}>Optimal (0 errors)</span>
              </div>
              <div className="bar"><i style={{ width: '100%', background: 'var(--green)' }} /></div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span>Amazon S3 Asset Bucket</span>
                <span style={{ color: 'var(--blue)', fontWeight: 600 }}>Sync Active</span>
              </div>
              <div className="bar"><i style={{ width: '92%', background: 'var(--blue)' }} /></div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span>MFA Adoption Rate</span>
                <span className="mono" style={{ fontSize: '11px' }}>
                  {Math.round((mfaEnforcedUsers / (totalUsers || 1)) * 100)}% ({mfaEnforcedUsers}/{totalUsers})
                </span>
              </div>
              <div className="bar"><i style={{ width: `${Math.round((mfaEnforcedUsers / (totalUsers || 1)) * 100)}%`, background: 'var(--purple)' }} /></div>
            </div>
          </div>
        </div>
      </div>

      {/* Tenant Workspaces Overview Table */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div className="sechead" style={{ marginBottom: '14px' }}>
          <div>
            <h2 style={{ fontSize: '15px' }}>Enterprise Tenant Workspaces</h2>
            <div className="hint">Active client organizations and resource allocation</div>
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
                <th>Workspace Organization</th>
                <th>Domain</th>
                <th>Allocated Seats</th>
                <th>3D Models</th>
                <th>Storage</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((org: any) => (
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
                  <td className="mono" style={{ fontSize: '12px' }}>{org.domain}</td>
                  <td>{org.seats} seats</td>
                  <td>{org.modelsCount || 6} models</td>
                  <td className="mono" style={{ fontSize: '12px' }}>{org.storageGb} GB</td>
                  <td>
                    <span className="chip live" style={{ textTransform: 'capitalize' }}>
                      {org.status || 'Active'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Link to="/projects" className="btn btn-sec" style={{ height: '26px', fontSize: '11px', padding: '0 8px' }}>
                      Open Studio
                    </Link>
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

