import React, { useState } from 'react';
import { SceneConfig, VersionSnapshot } from '../../../types';
import { HistoryIcon, PlusIcon, RotateCcwIcon, CheckCircleIcon, TrashIcon } from '../../icons';
import { useStore } from '../../../state/store';
import { useAuth } from '../../../context/AuthContext';
import { computeConfigChangeSummary } from '../../../utils/versionDiff';
import { snapshotCfg, MAX_VERSIONS } from '../../../utils/versionSnapshot';

interface VersionHistoryInspectorProps {
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  previewingVersion?: VersionSnapshot | null;
  onTogglePreview?: (snapshot: VersionSnapshot | null) => void;
  onOpenCompare?: (snapshot: VersionSnapshot) => void;
}

export const VersionHistoryInspector: React.FC<VersionHistoryInspectorProps> = ({
  config,
  onUpdateConfig,
  previewingVersion = null,
  onTogglePreview,
  onOpenCompare,
}) => {
  const { showToast } = useStore();
  const { currentUser } = useAuth();

  const [isCreating, setIsCreating] = useState(false);
  const [snapshotName, setSnapshotName] = useState('');
  const [snapshotDescription, setSnapshotDescription] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'manual' | 'auto'>('all');

  // Inline Rename State
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Dropdown More menu state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const versions = config.versions || [];

  const handleCreateSnapshot = () => {
    if (!snapshotName.trim()) {
      showToast('Please enter a name for this version snapshot');
      return;
    }

    const currentUserName = currentUser
      ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
      : 'Author';

    const lastVersion = versions[0];
    const computedSummary = computeConfigChangeSummary(lastVersion?.cfg, config);

    const newSnapshot: VersionSnapshot = {
      id: 'ver_' + Date.now(),
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        month: 'short',
        day: 'numeric',
      }),
      createdAt: Date.now(),
      user: currentUserName,
      name: snapshotName.trim(),
      note: snapshotName.trim(),
      description: snapshotDescription.trim() || undefined,
      type: 'manual',
      changeSummary: computedSummary,
      cfg: snapshotCfg(config),
    };

    onUpdateConfig((c) => ({
      ...c,
      versions: [newSnapshot, ...(c.versions || [])].slice(0, MAX_VERSIONS + 1),
    }));

    setSnapshotName('');
    setSnapshotDescription('');
    setIsCreating(false);
    showToast(`Saved snapshot: "${newSnapshot.name}"`);
  };

  const handleRestoreVersion = (snapshot: VersionSnapshot) => {
    const currentUserName = currentUser
      ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
      : 'Author';

    // 1. Create a safety backup checkpoint of the current draft state before restoring
    const safetyBackup: VersionSnapshot = {
      id: 'ver_backup_' + Date.now(),
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        month: 'short',
        day: 'numeric',
      }),
      createdAt: Date.now(),
      user: currentUserName,
      name: `Backup before restoring "${snapshot.name || snapshot.note}"`,
      note: `Backup before restoring "${snapshot.name || snapshot.note}"`,
      description: 'Automatic safety checkpoint created before version restore',
      type: 'restore',
      changeSummary: ['Safety checkpoint before rollback'],
      cfg: snapshotCfg(config),
    };

    // 2. Restore the version's config while preserving all version history + safety backup
    onUpdateConfig((c) => ({
      ...snapshot.cfg,
      versions: [safetyBackup, ...(c.versions || [])].slice(0, MAX_VERSIONS + 1),
    }));

    // If currently previewing this version, exit preview mode
    if (onTogglePreview && previewingVersion?.id === snapshot.id) {
      onTogglePreview(null);
    }

    showToast(`Restored version: "${snapshot.name || snapshot.note}" (Safety backup saved)`);
  };

  const handleDuplicateVersion = (snapshot: VersionSnapshot) => {
    const currentUserName = currentUser
      ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
      : 'Author';

    const duplicateSnapshot: VersionSnapshot = {
      ...snapshot,
      id: 'ver_' + Date.now(),
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        month: 'short',
        day: 'numeric',
      }),
      createdAt: Date.now(),
      user: currentUserName,
      name: `${snapshot.name || snapshot.note} (Copy)`,
      note: `${snapshot.name || snapshot.note} (Copy)`,
      type: 'manual',
      cfg: snapshotCfg(snapshot.cfg),
    };

    onUpdateConfig((c) => ({
      ...c,
      versions: [duplicateSnapshot, ...(c.versions || [])].slice(0, MAX_VERSIONS + 1),
    }));

    setOpenMenuId(null);
    showToast(`Duplicated snapshot as "${duplicateSnapshot.name}"`);
  };

  const handleDeleteVersion = (id: string, name: string) => {
    onUpdateConfig((c) => ({
      ...c,
      versions: (c.versions || []).filter((v) => v.id !== id),
    }));

    if (onTogglePreview && previewingVersion?.id === id) {
      onTogglePreview(null);
    }

    setOpenMenuId(null);
    showToast(`Deleted version "${name}"`);
  };

  const handleStartRename = (ver: VersionSnapshot) => {
    setEditingVersionId(ver.id);
    setEditName(ver.name || ver.note || '');
    setEditDescription(ver.description || '');
    setOpenMenuId(null);
  };

  const handleSaveRename = (id: string) => {
    if (!editName.trim()) {
      showToast('Version name cannot be empty');
      return;
    }

    onUpdateConfig((c) => ({
      ...c,
      versions: (c.versions || []).map((v) =>
        v.id === id
          ? {
              ...v,
              name: editName.trim(),
              note: editName.trim(),
              description: editDescription.trim() || undefined,
            }
          : v
      ),
    }));

    setEditingVersionId(null);
    showToast('Updated version details');
  };

  // Filter versions
  const filteredVersions = versions.filter((v) => {
    if (activeFilter === 'manual') return v.type === 'manual' || !v.type;
    if (activeFilter === 'auto') return v.type === 'auto' || v.type === 'restore';
    return true;
  });

  const manualCount = versions.filter((v) => v.type === 'manual' || !v.type).length;
  const autoCount = versions.filter((v) => v.type === 'auto' || v.type === 'restore').length;

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <HistoryIcon size={14} />
        </div>
        <div>
          <h3>Version History</h3>
          <div className="t">Revisions, Snapshots &amp; Diff</div>
        </div>
      </div>

      <div className="rp-b">
        {/* Create Milestone Snapshot Section */}
        <div className="grp">
          <div className="gh" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>Save Snapshot</span>
            {!isCreating && (
              <button
                className="add"
                aria-label="Save snapshot"
                onClick={() => setIsCreating(true)}
                title="Create a new named version snapshot"
              >
                <PlusIcon size={14} />
              </button>
            )}
          </div>

          {isCreating ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                placeholder="Version Name (e.g. Red Leather Product)"
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  fontSize: '12px',
                  outline: 'none',
                  fontWeight: 500,
                }}
                autoFocus
              />
              <textarea
                value={snapshotDescription}
                onChange={(e) => setSnapshotDescription(e.target.value)}
                placeholder="Optional description of changes made in this revision..."
                rows={2}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  fontSize: '11px',
                  outline: 'none',
                  resize: 'none',
                  fontFamily: 'inherit',
                }}
              />
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  className="btn btn-pri"
                  style={{ flex: 1, height: '28px', fontSize: '11px' }}
                  onClick={handleCreateSnapshot}
                >
                  Save Snapshot
                </button>
                <button
                  className="btn btn-sec"
                  style={{ height: '28px', fontSize: '11px' }}
                  onClick={() => {
                    setIsCreating(false);
                    setSnapshotName('');
                    setSnapshotDescription('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
              Save named milestones to preserve model looks, compare iterations, and safely restore.
            </div>
          )}
        </div>

        {/* Current Working State Banner Card */}
        <div className="grp" style={{ paddingBottom: '12px' }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--r-sm)',
              border: '1.5px solid var(--accent, #111)',
              background: 'rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: '#16A34A',
                    display: 'inline-block',
                  }}
                />
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink)' }}>
                  Current Working Draft
                </span>
              </div>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  padding: '1px 6px',
                  borderRadius: '10px',
                  background: 'rgba(22, 163, 74, 0.12)',
                  color: '#15803D',
                }}
              >
                Active
              </span>
            </div>
            <div style={{ fontSize: '10.5px', color: 'var(--ink-3)' }}>
              Live session in 3D editor. Modifications auto-sync to project.
            </div>
          </div>
        </div>

        {/* Version List & Filter Tabs */}
        <div className="grp">
          <div className="gh" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>Revisions ({versions.length})</span>
          </div>

          {/* Filter Pills */}
          <div
            style={{
              display: 'flex',
              gap: '4px',
              marginTop: '4px',
              marginBottom: '10px',
              background: 'var(--bg-2, #f5f5f5)',
              padding: '3px',
              borderRadius: 'var(--r-sm, 6px)',
            }}
          >
            <button
              type="button"
              style={{
                flex: 1,
                padding: '4px 0',
                fontSize: '10.5px',
                fontWeight: activeFilter === 'all' ? 700 : 500,
                borderRadius: '4px',
                border: 'none',
                background: activeFilter === 'all' ? 'var(--card-bg, #fff)' : 'transparent',
                color: activeFilter === 'all' ? 'var(--ink)' : 'var(--ink-3)',
                cursor: 'pointer',
                boxShadow: activeFilter === 'all' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                transition: 'all 0.15s ease',
              }}
              onClick={() => setActiveFilter('all')}
            >
              All ({versions.length})
            </button>
            <button
              type="button"
              style={{
                flex: 1,
                padding: '4px 0',
                fontSize: '10.5px',
                fontWeight: activeFilter === 'manual' ? 700 : 500,
                borderRadius: '4px',
                border: 'none',
                background: activeFilter === 'manual' ? 'var(--card-bg, #fff)' : 'transparent',
                color: activeFilter === 'manual' ? 'var(--ink)' : 'var(--ink-3)',
                cursor: 'pointer',
                boxShadow: activeFilter === 'manual' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                transition: 'all 0.15s ease',
              }}
              onClick={() => setActiveFilter('manual')}
            >
              Manual ({manualCount})
            </button>
            <button
              type="button"
              style={{
                flex: 1,
                padding: '4px 0',
                fontSize: '10.5px',
                fontWeight: activeFilter === 'auto' ? 700 : 500,
                borderRadius: '4px',
                border: 'none',
                background: activeFilter === 'auto' ? 'var(--card-bg, #fff)' : 'transparent',
                color: activeFilter === 'auto' ? 'var(--ink)' : 'var(--ink-3)',
                cursor: 'pointer',
                boxShadow: activeFilter === 'auto' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                transition: 'all 0.15s ease',
              }}
              onClick={() => setActiveFilter('auto')}
            >
              Auto-saved ({autoCount})
            </button>
          </div>

          {filteredVersions.length === 0 ? (
            <div
              style={{
                padding: '16px 12px',
                textAlign: 'center',
                fontSize: '11px',
                color: 'var(--ink-3)',
                borderRadius: 'var(--r-sm)',
                border: '1px dashed var(--line)',
              }}
            >
              {activeFilter === 'manual'
                ? 'No manual snapshots yet. Click "+" above to save a named milestone.'
                : activeFilter === 'auto'
                ? 'No auto-saved revisions yet. Major project edits automatically appear here.'
                : 'No version history recorded yet.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredVersions.map((ver) => {
                const isPreviewing = previewingVersion?.id === ver.id;
                const isEditing = editingVersionId === ver.id;
                const isAuto = ver.type === 'auto';
                const isRestoreBackup = ver.type === 'restore';

                return (
                  <div
                    key={ver.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--r-sm)',
                      border: isPreviewing ? '1.5px solid var(--accent, #111)' : '1px solid var(--line)',
                      background: isPreviewing ? 'rgba(0,0,0,0.02)' : 'var(--card-bg, #fff)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      position: 'relative',
                      boxShadow: isPreviewing ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                    }}
                  >
                    {/* Inline Edit Form */}
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Version Name"
                          style={{
                            width: '100%',
                            padding: '5px 8px',
                            borderRadius: 'var(--r-sm)',
                            border: '1px solid var(--line)',
                            fontSize: '11.5px',
                            fontWeight: 600,
                          }}
                        />
                        <textarea
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Description (optional)"
                          rows={2}
                          style={{
                            width: '100%',
                            padding: '5px 8px',
                            borderRadius: 'var(--r-sm)',
                            border: '1px solid var(--line)',
                            fontSize: '11px',
                            resize: 'none',
                          }}
                        />
                        <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                          <button
                            className="btn btn-pri"
                            style={{ flex: 1, height: '24px', fontSize: '10.5px' }}
                            onClick={() => handleSaveRename(ver.id)}
                          >
                            Save
                          </button>
                          <button
                            className="btn btn-sec"
                            style={{ height: '24px', fontSize: '10.5px' }}
                            onClick={() => setEditingVersionId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Top Header: Title, Type Badge & Timestamp */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: '9px',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  padding: '1px 5px',
                                  borderRadius: '3px',
                                  background: isAuto
                                    ? 'rgba(245, 158, 11, 0.12)'
                                    : isRestoreBackup
                                    ? 'rgba(107, 114, 128, 0.12)'
                                    : 'rgba(59, 130, 246, 0.12)',
                                  color: isAuto ? '#B45309' : isRestoreBackup ? '#4B5563' : '#1D4ED8',
                                }}
                              >
                                {isAuto ? 'Auto-save' : isRestoreBackup ? 'Backup' : 'Snapshot'}
                              </span>

                              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>
                                {ver.name || ver.note}
                              </span>
                            </div>

                            {ver.description && (
                              <div style={{ fontSize: '10.5px', color: 'var(--ink-2)', marginTop: '2px', lineHeight: 1.3 }}>
                                {ver.description}
                              </div>
                            )}
                          </div>

                          {/* 3-Dot More Menu */}
                          <div style={{ position: 'relative' }}>
                            <button
                              type="button"
                              onClick={() => setOpenMenuId(openMenuId === ver.id ? null : ver.id)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--ink-3)',
                                cursor: 'pointer',
                                padding: '2px 4px',
                                fontSize: '13px',
                                lineHeight: 1,
                                borderRadius: '4px',
                              }}
                              title="Version options"
                            >
                              •••
                            </button>

                            {openMenuId === ver.id && (
                              <div
                                style={{
                                  position: 'absolute',
                                  top: '20px',
                                  right: '0',
                                  width: '120px',
                                  background: 'var(--card-bg, #fff)',
                                  border: '1px solid var(--line)',
                                  borderRadius: 'var(--r-sm)',
                                  boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                                  zIndex: 100,
                                  overflow: 'hidden',
                                  display: 'flex',
                                  flexDirection: 'column',
                                }}
                              >
                                <button
                                  type="button"
                                  style={{
                                    padding: '7px 10px',
                                    textAlign: 'left',
                                    fontSize: '11px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: 'var(--ink)',
                                  }}
                                  onClick={() => handleStartRename(ver)}
                                >
                                  ✏️ Rename
                                </button>
                                <button
                                  type="button"
                                  style={{
                                    padding: '7px 10px',
                                    textAlign: 'left',
                                    fontSize: '11px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: 'var(--ink)',
                                  }}
                                  onClick={() => handleDuplicateVersion(ver)}
                                >
                                  📋 Duplicate
                                </button>
                                <button
                                  type="button"
                                  style={{
                                    padding: '7px 10px',
                                    textAlign: 'left',
                                    fontSize: '11px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: 'var(--red, #e74c3c)',
                                    borderTop: '1px solid var(--line)',
                                  }}
                                  onClick={() => handleDeleteVersion(ver.id, ver.name || ver.note)}
                                >
                                  🗑️ Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Metadata: Timestamp & Author */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px', color: 'var(--ink-3)' }}>
                          <span style={{ fontFamily: 'Space Mono, monospace' }}>{ver.timestamp}</span>
                          <span>by {ver.user}</span>
                        </div>

                        {/* Change Summary Bullets / Tags */}
                        {ver.changeSummary && ver.changeSummary.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '3px',
                              padding: '5px 8px',
                              borderRadius: '4px',
                              background: 'var(--bg, #f8f8f8)',
                            }}
                          >
                            {ver.changeSummary.slice(0, 3).map((change, cIdx) => (
                              <span
                                key={cIdx}
                                style={{
                                  fontSize: '9.5px',
                                  color: 'var(--ink-2)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                }}
                              >
                                • {change}
                              </span>
                            ))}
                            {ver.changeSummary.length > 3 && (
                              <span style={{ fontSize: '9.5px', color: 'var(--ink-3)' }}>
                                +{ver.changeSummary.length - 3} more
                              </span>
                            )}
                          </div>
                        )}

                        {/* Interactive Actions Row */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr 1.2fr',
                            gap: '4px',
                            marginTop: '2px',
                          }}
                        >
                          {/* Live 3D Preview Toggle */}
                          <button
                            type="button"
                            className={`btn ${isPreviewing ? 'btn-pri' : 'btn-sec'}`}
                            style={{
                              height: '24px',
                              fontSize: '10.5px',
                              padding: '0 4px',
                              justifyContent: 'center',
                            }}
                            onClick={() => {
                              if (onTogglePreview) {
                                onTogglePreview(isPreviewing ? null : ver);
                              }
                            }}
                            title={isPreviewing ? 'Exit live 3D preview' : 'Preview this version in 3D viewer'}
                          >
                            {isPreviewing ? '👁️ Viewing' : '👁️ Preview'}
                          </button>

                          {/* Compare Diff */}
                          <button
                            type="button"
                            className="btn btn-sec"
                            style={{
                              height: '24px',
                              fontSize: '10.5px',
                              padding: '0 4px',
                              justifyContent: 'center',
                            }}
                            onClick={() => {
                              if (onOpenCompare) {
                                onOpenCompare(ver);
                              }
                            }}
                            title="Compare before/after differences with current state"
                          >
                            ⚖️ Compare
                          </button>

                          {/* Safe Restore */}
                          <button
                            type="button"
                            className="btn btn-sec"
                            style={{
                              height: '24px',
                              fontSize: '10.5px',
                              padding: '0 6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                            }}
                            onClick={() => handleRestoreVersion(ver)}
                            title="Safely restore this version (creates automatic backup)"
                          >
                            <RotateCcwIcon size={10} />
                            <span>Restore</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
