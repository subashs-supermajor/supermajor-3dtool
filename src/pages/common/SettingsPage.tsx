import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../state/store';
import { useAuth } from '../../context/AuthContext';
import { workspaceSettingsApi } from '../../services/api/workspaceSettingsApi';
import { ShieldIcon, BoxIcon, SaveIcon, SettingsIcon, FolderIcon, GridIcon, AlertTriangleIcon 
} from '../../components/icons';

const CATEGORIES = ['Eyewear', 'Watches', 'Jewelry', 'Handbags', 'Footwear', 'Other'];
const INITIAL_DOMAINS: string[] = [];

type SettingsTab = 'general' | 'specs' | 'brand' | 'billing' | 'api' | 'danger';

export const SettingsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { org, budgets, addBudget, showToast } = useStore();
  const { currentUser, role } = useAuth();
  const tabParam = searchParams.get('tab') as SettingsTab | null;
  const [activeTab, setActiveTab] = useState<SettingsTab>(tabParam || 'general');

  useEffect(() => {
    const t = searchParams.get('tab') as SettingsTab | null;
    if (t && ['general', 'specs', 'brand', 'billing', 'api', 'danger'].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  // General tab state
  const [workspaceName, setWorkspaceName] = useState(org?.name || 'Aerobar Eyewear');
  const [workspaceSlug, setWorkspaceSlug] = useState('aerobar');
  const [watermark, setWatermark] = useState(true);
  const [publicShare, setPublicShare] = useState(true);
  const [embedDomains, setEmbedDomains] = useState<string[]>(INITIAL_DOMAINS);
  const [newDomain, setNewDomain] = useState('');
  const [showAddDomain, setShowAddDomain] = useState(false);

  // Specs tab state
  const [editBudgets, setEditBudgets] = useState<Record<string, number>>({ ...budgets });
  const [maxFileSize, setMaxFileSize] = useState(25);

  // Brand tab state
  const [brandTheme, setBrandTheme] = useState('Adaptive Light');

  // API tab state
  const [showNewKeyForm, setShowNewKeyForm] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [apiKeys, setApiKeys] = useState<{ id: string; name: string; key: string; created: string }[]>([
    { id: 'k1', name: 'Shopify Storefront WebXR', key: 'sm_live_8f7b2c9e10a4b3d7', created: '2026-08-12' },
  ]);

  // Sync & persistence state
  const [isSaving, setIsSaving] = useState(false);
  const [dynamoSyncStatus, setDynamoSyncStatus] = useState<{ synced: boolean; source?: string } | null>(null);

  // Fetch settings from backend DynamoDB on mount
  useEffect(() => {
    let isMounted = true;
    workspaceSettingsApi.getSettings().then((s) => {
      if (!isMounted || !s) return;
      if (s.workspaceName) setWorkspaceName(s.workspaceName);
      if (s.workspaceSlug) setWorkspaceSlug(s.workspaceSlug);
      if (typeof s.watermark === 'boolean') setWatermark(s.watermark);
      if (typeof s.publicShare === 'boolean') setPublicShare(s.publicShare);
      if (Array.isArray(s.embedDomains) && s.embedDomains.length > 0) setEmbedDomains(s.embedDomains);
      if (s.budgets && Object.keys(s.budgets).length > 0) setEditBudgets(s.budgets);
      if (s.maxFileSize) setMaxFileSize(s.maxFileSize);
      if (s.brandTheme) setBrandTheme(s.brandTheme);
      if (Array.isArray(s.apiKeys) && s.apiKeys.length > 0) setApiKeys(s.apiKeys);
      setDynamoSyncStatus({ synced: Boolean(s.persistedInDynamo), source: (s as any).source });
    }).catch((err) => console.warn('[settings load error]', err));
    return () => { isMounted = false; };
  }, []);

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const payload = {
        workspaceName,
        workspaceSlug,
        watermark,
        publicShare,
        embedDomains,
        budgets: editBudgets,
        maxFileSize,
        brandTheme,
        apiKeys,
      };

      // update store budgets
      Object.entries(editBudgets).forEach(([cat, val]) => addBudget(cat, val));

      const res = await workspaceSettingsApi.updateSettings(payload);
      setDynamoSyncStatus({
        synced: Boolean(res.dynamoSuccess),
        source: res.source,
      });

      if (res.dynamoSuccess) {
        showToast('✅ Workspace settings saved & synced to DynamoDB');
      } else if (res.warning) {
        showToast(`Workspace settings saved locally. ${res.warning}`);
      } else {
        showToast('Workspace settings saved successfully');
      }
    } catch (err: any) {
      showToast(`Error saving settings: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: 'General & Embeds', icon: <SettingsIcon size={14} /> },
    { id: 'specs', label: '3D Spec Rules', icon: <BoxIcon size={14} /> },
    { id: 'brand', label: 'Brand & Viewer', icon: <FolderIcon size={14} /> },
    { id: 'billing', label: 'Plan & Quotas', icon: <GridIcon size={14} /> },
    { id: 'api', label: 'API Keys', icon: <ShieldIcon size={14} /> },
    { id: 'danger', label: 'Danger Zone', icon: <AlertTriangleIcon size={14} /> },
  ];

  const handleAddDomain = () => {
    if (!newDomain.trim()) return;
    const cleanDomain = newDomain.trim().toLowerCase().replace(/^https?:\/\//, '');
    if (!embedDomains.includes(cleanDomain)) {
      const updated = [...embedDomains, cleanDomain];
      setEmbedDomains(updated);
      workspaceSettingsApi.updateSettings({ embedDomains: updated }).catch(() => {});
      showToast(`Domain ${cleanDomain} added to whitelist`);
    }
    setNewDomain('');
    setShowAddDomain(false);
  };

  const handleRemoveDomain = (d: string) => {
    const updated = embedDomains.filter((item) => item !== d);
    setEmbedDomains(updated);
    workspaceSettingsApi.updateSettings({ embedDomains: updated }).catch(() => {});
    showToast(`Domain ${d} removed`);
  };

  const handleCreateKey = () => {
    if (!newKeyName.trim()) return;
    const newK = {
      id: `k-${Date.now()}`,
      name: newKeyName.trim(),
      key: `sm_live_${Math.random().toString(36).substring(2, 12)}${Math.random().toString(36).substring(2, 8)}`,
      created: new Date().toISOString().split('T')[0],
    };
    const updatedKeys = [newK, ...apiKeys];
    setApiKeys(updatedKeys);
    workspaceSettingsApi.updateSettings({ apiKeys: updatedKeys }).catch(() => {});
    setNewKeyName('');
    setShowNewKeyForm(false);
    showToast(`API key "${newK.name}" created`);
  };

  return (
    <div className="admin-content-scroll">
      {/* Page Header */}
      <div className="phead" style={{ marginBottom: '22px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <span className="chip" style={{ background: 'var(--blue-bg)', color: 'var(--blue)', fontWeight: 600, fontSize: '11px' }}>
              WORKSPACE SETTINGS
            </span>
            <span className="chip" style={{ fontSize: '11px' }}>{workspaceName}</span>
            {role === 'SUPER_ADMIN' && (
              <span className="chip" style={{ background: 'rgba(147, 51, 234, 0.12)', color: '#9333ea', fontWeight: 600, fontSize: '11px' }}>
                SUPERADMIN ACCESS
              </span>
            )}
            {dynamoSyncStatus && (
              <span
                className="chip"
                style={{
                  fontSize: '11px',
                  background: dynamoSyncStatus.synced ? 'rgba(16, 185, 129, 0.12)' : 'var(--sunken)',
                  color: dynamoSyncStatus.synced ? '#10b981' : 'var(--ink-2)',
                  fontWeight: 500,
                }}
                title={dynamoSyncStatus.synced ? 'Synced with backend DynamoDB' : 'Stored locally and ready for DynamoDB sync'}
              >
                {dynamoSyncStatus.synced ? '● DynamoDB Synced' : '○ DynamoDB Ready'}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 600 }}>Workspace Configuration</h1>
          <div className="sub">Manage workspace branding, 3D polygon thresholds, iframe embed whitelists, and developer API keys</div>
        </div>
        <div className="sp" />
        <button
          className="btn btn-pri"
          onClick={handleSaveAll}
          disabled={isSaving}
          style={{ opacity: isSaving ? 0.7 : 1, cursor: isSaving ? 'not-allowed' : 'pointer' }}
        >
          <SaveIcon size={14} />
          <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      {/* Tab Bar */}
      <div className="settings-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`settings-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ── TAB 1: GENERAL & EMBEDS ── */}
      {activeTab === 'general' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Workspace Details</h3>
                <p>Public identity and custom vanity URLs for 3D viewers</p>
              </div>
            </div>

            <div className="settings-field">
              <label>Workspace Name</label>
              <div className="settings-input-addon">
                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="e.g. Aerobar Eyewear"
                />
              </div>
            </div>

            <div className="settings-field">
              <label>Workspace URL Slug</label>
              <div className="settings-input-addon">
                <input
                  type="text"
                  value={workspaceSlug}
                  onChange={(e) => setWorkspaceSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                  placeholder="e.g. aerobar"
                />
                <span className="addon-text">viewer.supermajor.io/{workspaceSlug || 'workspace'}</span>
              </div>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Viewer &amp; Publishing Permissions</h3>
                <p>Control client access, link sharing, and embedded branding</p>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-title">Display Super Major Watermark</div>
                <div className="settings-row-desc">Show subtle branding badge on embedded 3D WebXR viewers</div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={watermark}
                  onChange={() => setWatermark(!watermark)}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-title">Public Shareable Links (/v/:modelId)</div>
                <div className="settings-row-desc">Allow external reviewers and clients to view published 3D assets without logging in</div>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={publicShare}
                  onChange={() => setPublicShare(!publicShare)}
                />
                <span className="settings-switch-slider" />
              </label>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Embed Domain Whitelist</h3>
                <p>Only these authorized domains can embed your 3D viewers inside an iframe</p>
              </div>
              <button
                className="btn btn-sec"
                style={{ height: '28px', fontSize: '11px' }}
                onClick={() => setShowAddDomain(true)}
              >
                <span>+ Add Domain</span>
              </button>
            </div>

            {showAddDomain && (
              <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', padding: '12px', background: 'var(--sunken)', borderRadius: 'var(--r-sm)' }}>
                <div className="settings-input-addon" style={{ flex: 1 }}>
                  <input
                    type="text"
                    placeholder="e.g. store.com"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddDomain()}
                  />
                </div>
                <button className="btn btn-pri" style={{ height: '34px', fontSize: '12px' }} onClick={handleAddDomain}>
                  Add
                </button>
                <button className="btn btn-sec" style={{ height: '34px', fontSize: '12px' }} onClick={() => setShowAddDomain(false)}>
                  Cancel
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {embedDomains.map((d) => (
                <div
                  key={d}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    background: 'var(--sunken)',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--line-2)',
                  }}
                >
                  <span className="mono" style={{ fontSize: '12px', fontWeight: 600 }}>{d}</span>
                  <button
                    onClick={() => handleRemoveDomain(d)}
                    style={{ fontSize: '11px', color: 'var(--red, #e74c3c)', cursor: 'pointer', background: 'none', border: 'none' }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: 3D SPEC RULES ── */}
      {activeTab === 'specs' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Target Triangle Budget by Category</h3>
                <p>Models exceeding these polygon thresholds will display validation warnings in Studio and pre-publish checks</p>
              </div>
              <button
                className="btn btn-sec"
                style={{ height: '28px', fontSize: '11px' }}
                onClick={() => {
                  CATEGORIES.forEach((cat) => addBudget(cat, editBudgets[cat] || 50000));
                  workspaceSettingsApi.updateSettings({ budgets: editBudgets, maxFileSize }).catch(() => {});
                  showToast('Triangle budget limits saved to workspace settings');
                }}
              >
                <span>Save Limits</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {CATEGORIES.map((cat) => (
                <div key={cat} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center', gap: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>{cat}</label>
                  <div className="settings-input-addon">
                    <input
                      type="number"
                      step={5000}
                      min={10000}
                      max={500000}
                      value={editBudgets[cat] || 50000}
                      onChange={(e) => setEditBudgets({ ...editBudgets, [cat]: Number(e.target.value) })}
                    />
                    <span className="addon-text">triangles</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Single 3D File Size Constraint</h3>
                <p>Maximum allowed file size for uploaded GLB/GLTF geometry bundles</p>
              </div>
            </div>

            <div className="settings-field">
              <label>Max Geometry File Size</label>
              <div className="settings-input-addon" style={{ maxWidth: '240px' }}>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={maxFileSize}
                  onChange={(e) => setMaxFileSize(Number(e.target.value))}
                />
                <span className="addon-text">MB per file</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: BRAND & VIEWER ── */}
      {activeTab === 'brand' && (
        <div style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Workspace Brand Mark</h3>
                <p>Custom logo displayed in viewer navigation header and embed corner overlay</p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '12px' }}>
              <div
                style={{
                  width: '72px',
                  height: '72px',
                  borderRadius: 'var(--r-md)',
                  border: '2px dashed var(--line-2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: 'var(--ink-3)',
                  flexDirection: 'column',
                  gap: '4px',
                  background: 'var(--sunken)',
                }}
                onClick={() => showToast('Click to upload PNG or SVG brand mark (max 2MB)')}
              >
                <BoxIcon size={20} />
                <span style={{ fontSize: '10px' }}>Upload</span>
              </div>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600 }}>Company Logo</div>
                <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginTop: '2px' }}>
                  Recommended: Transparent PNG or SVG, minimum 256x256 px.
                </div>
              </div>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Watermark Accent Theme</h3>
                <p>Appearance of corner badges on external WebXR embeds</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              {['Adaptive Light', 'Dark Minimal', 'Accent Color'].map((theme) => (
                <button
                  key={theme}
                  className={`btn ${brandTheme === theme ? 'btn-pri' : 'btn-sec'}`}
                  style={{ fontSize: '12px', height: '32px' }}
                  onClick={() => {
                    setBrandTheme(theme);
                    workspaceSettingsApi.updateSettings({ brandTheme: theme }).catch(() => {});
                    showToast(`Selected theme: ${theme}`);
                  }}
                >
                  {theme}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: PLAN & QUOTAS ── */}
      {activeTab === 'billing' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Enterprise Studio Tier</h3>
                <p>Resource utilization and monthly workspace allocation</p>
              </div>
              <span className="chip live">Active Subscription</span>
            </div>

            <div className="grid g3" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '18px' }}>
              <div style={{ padding: '14px', background: 'var(--sunken)', borderRadius: 'var(--r-sm)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>Team Seats</div>
                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                  {org?.seats?.u || 4} / {org?.seats?.t || 10}
                </div>
              </div>

              <div style={{ padding: '14px', background: 'var(--sunken)', borderRadius: 'var(--r-sm)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>3D Models</div>
                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                  {org?.models?.t || 50} total
                </div>
              </div>

              <div style={{ padding: '14px', background: 'var(--sunken)', borderRadius: 'var(--r-sm)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>Cloud S3 Storage</div>
                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                  {org?.storage?.t || 25} GB
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-pri" style={{ fontSize: '12px', height: '32px' }} onClick={() => showToast('Plan upgrade request submitted')}>
                Upgrade Capacity
              </button>
              <button className="btn btn-sec" style={{ fontSize: '12px', height: '32px' }} onClick={() => showToast('Billing portal opened')}>
                Billing Invoices
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 5: API KEYS ── */}
      {activeTab === 'api' && (
        <div style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3>Workspace REST API Keys</h3>
                <p>Generate secret tokens to automate 3D publishing and fetch GLB asset links</p>
              </div>
              <button
                className="btn btn-pri"
                style={{ height: '28px', fontSize: '11px' }}
                onClick={() => setShowNewKeyForm(!showNewKeyForm)}
              >
                <span>+ Create Key</span>
              </button>
            </div>

            {showNewKeyForm && (
              <div style={{ padding: '14px', background: 'var(--sunken)', borderRadius: 'var(--r-sm)', display: 'flex', gap: '8px', marginBottom: '16px' }}>
                <div className="settings-input-addon" style={{ flex: 1 }}>
                  <input
                    placeholder="Key name, e.g. Shopify Embed Plugin"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateKey()}
                  />
                </div>
                <button className="btn btn-pri" style={{ height: '34px', fontSize: '12px' }} onClick={handleCreateKey}>
                  Generate
                </button>
                <button className="btn btn-sec" style={{ height: '34px', fontSize: '12px' }} onClick={() => setShowNewKeyForm(false)}>
                  Cancel
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {apiKeys.map((key) => (
                <div
                  key={key.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    background: 'var(--sunken)',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--line-2)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{key.name}</div>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                      {key.key} &bull; Created {key.created}
                    </div>
                  </div>
                  <button
                    className="btn btn-sec"
                    style={{ height: '26px', fontSize: '11px' }}
                    onClick={() => {
                      navigator.clipboard?.writeText(key.key);
                      showToast('API Key copied to clipboard');
                    }}
                  >
                    Copy Key
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 6: DANGER ZONE ── */}
      {activeTab === 'danger' && (
        <div style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="settings-card" style={{ borderColor: 'rgba(231,76,60,0.4)' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--red, #e74c3c)', marginBottom: '4px' }}>
              Delete Workspace
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '14px' }}>
              Permanently delete all 3D assets, textures, camera trajectories, and member access. This action cannot be reversed.
            </p>
            <button
              className="btn"
              style={{
                background: 'rgba(231,76,60,0.1)',
                color: '#e74c3c',
                border: '1px solid rgba(231,76,60,0.3)',
                fontSize: '12px',
                height: '32px',
              }}
              onClick={() => showToast('Workspace deletion requires Super Admin approval')}
            >
              Delete this workspace
            </button>
          </div>

          <div className="settings-card" style={{ borderColor: 'rgba(243,156,18,0.4)' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>Export Complete Workspace Data</h3>
            <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '14px' }}>
              Download an archive of all GLTF 3D files, custom diffuse textures, hotspot annotations, and JSON metadata.
            </p>
            <button
              className="btn btn-sec"
              style={{ fontSize: '12px', height: '32px' }}
              onClick={() => showToast('Export job queued — download link will be sent via email')}
            >
              Request Data Export (.ZIP)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

