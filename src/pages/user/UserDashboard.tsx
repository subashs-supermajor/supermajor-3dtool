import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../state/store';
import { BoxIcon, FolderIcon, CheckCircleIcon, SettingsIcon, PlusIcon } from '../../components/icons';

export const UserDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { projects = [], models = [], budgets = {}, getAllModels } = useStore();
  const allModels = models.length > 0 ? models : getAllModels ? getAllModels() : [];

  return (
    <div className="admin-content-scroll">
      <div className="phead" style={{ marginBottom: '24px' }}>
        <div>
          <h1>Welcome, {currentUser?.firstName || 'Creator'}!</h1>
          <div className="sub">Your personalized 3D asset studio &amp; materials workspace</div>
        </div>
        <div className="sp" />
        <Link to="/projects" className="btn btn-pri">
          <BoxIcon size={14} />
          <span>Open 3D Studio</span>
        </Link>
      </div>

      <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: '28px' }}>
        <div className="tile">
          <div className="ti" style={{ background: 'var(--moss-bg)', color: 'var(--moss)' }}>
            <FolderIcon size={16} />
          </div>
          <div className="k">My 3D Projects</div>
          <div className="v">{projects.length}</div>
          <div className="m">Active collections</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--clay-bg)', color: 'var(--clay)' }}>
            <BoxIcon size={16} />
          </div>
          <div className="k">Configured 3D Models</div>
          <div className="v">{allModels.length}</div>
          <div className="m">Interactive WebXR assets</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--purple-bg)', color: 'var(--purple)' }}>
            <CheckCircleIcon size={16} />
          </div>
          <div className="k">Spec Compliance</div>
          <div className="v">100%</div>
          <div className="m">7-point validation passed</div>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="sechead">
        <h2>My Assigned 3D Projects</h2>
        <div className="sp" />
        <Link to="/projects" className="auth-link" style={{ fontSize: '12px' }}>
          View all in studio &rarr;
        </Link>
      </div>

      <div className="grid g3" style={{ gap: '16px', marginBottom: '28px' }}>
        {projects.map((proj) => {
          const count = allModels.filter((m: any) => m.projectId === proj.id || m.pid === proj.id).length;
          const catName = proj.cat || 'Eyewear';
          const budgetNum = (budgets && budgets[catName]) ? budgets[catName] : 60000;

          return (
            <div key={proj.id} className="card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '6px',
                    background: 'var(--sunken)',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <FolderIcon size={16} />
                </div>
                <div>
                  <h3 style={{ fontSize: '14px', fontWeight: 600 }}>{proj.name}</h3>
                  <div className="hint">{catName}</div>
                </div>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '14px' }}>
                {count} models &bull; Budget: {budgetNum.toLocaleString()} tris
              </p>
              <Link to="/projects" className="btn btn-sec" style={{ width: '100%', fontSize: '12px', justifyContent: 'center' }}>
                Edit in 3D Studio
              </Link>
            </div>
          );
        })}
      </div>

      {/* Quick Security Status */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              background: 'var(--blue-bg)',
              color: 'var(--blue)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <SettingsIcon size={20} />
          </div>
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 600 }}>Account Security &amp; Profile</h4>
            <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginTop: '2px' }}>
              Manage your password, active sessions, and multi-factor authentication.
            </p>
          </div>
        </div>

        <Link to="/profile" className="btn btn-sec">
          Manage Profile
        </Link>
      </div>
    </div>
  );
};
