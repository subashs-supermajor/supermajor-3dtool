import React, { useMemo, useState } from 'react';
import { SceneConfig, VersionSnapshot } from '../../../types';
import { HistoryIcon, PlusIcon, RotateCcwIcon, EyeIcon, MoreDotsIcon } from '../../icons';
import { useStore } from '../../../state/store';
import { useAuth } from '../../../context/AuthContext';
import { computeConfigChangeSummary, versionDisplayName, sceneKey } from '../../../utils/versionDiff';
import { snapshotCfg, MAX_VERSIONS } from '../../../utils/versionSnapshot';

interface VersionHistoryInspectorProps {
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  previewingVersion?: VersionSnapshot | null;
  onTogglePreview?: (snapshot: VersionSnapshot | null) => void;
  onOpenCompare?: (snapshot: VersionSnapshot) => void;
  /** Applies a saved version to the scene (keeps a backup of the current one). */
  onRestore?: (snapshot: VersionSnapshot) => void;
}

const timeLabel = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' });

export const VersionHistoryInspector: React.FC<VersionHistoryInspectorProps> = ({
  config,
  onUpdateConfig,
  previewingVersion = null,
  onTogglePreview,
  onOpenCompare,
  onRestore,
}) => {
  const { showToast } = useStore();
  const { currentUser } = useAuth();

  const [isCreating, setIsCreating] = useState(false);
  const [snapshotName, setSnapshotName] = useState('');
  const [showAuto, setShowAuto] = useState(true);
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const versions = config.versions || [];
  const userName = currentUser
    ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
    : 'Author';

  // The saved version that is exactly what's on stage now (restoring it would change nothing).
  const currentKey = useMemo(() => sceneKey(config), [config]);
  const sameAsNowId = useMemo(
    () => versions.find((v) => sceneKey(v.cfg) === currentKey)?.id ?? null,
    [versions, currentKey]
  );

  const handleCreateSnapshot = () => {
    const name = snapshotName.trim();
    if (!name) {
      showToast('Enter a name');
      return;
    }
    const newSnapshot: VersionSnapshot = {
      id: 'ver_' + Date.now(),
      timestamp: timeLabel(),
      createdAt: Date.now(),
      user: userName,
      name,
      note: name,
      type: 'manual',
      changeSummary: computeConfigChangeSummary(versions[0]?.cfg, config),
      cfg: snapshotCfg(config),
    };
    onUpdateConfig((c) => ({
      ...c,
      versions: [newSnapshot, ...(c.versions || [])].slice(0, MAX_VERSIONS + 1),
    }));
    setSnapshotName('');
    setIsCreating(false);
    showToast('Version saved');
  };

  const handleDuplicate = (snapshot: VersionSnapshot) => {
    const name = `${versionDisplayName(snapshot)} (Copy)`;
    const copy: VersionSnapshot = {
      ...snapshot,
      id: 'ver_' + Date.now(),
      timestamp: timeLabel(),
      createdAt: Date.now(),
      user: userName,
      name,
      note: name,
      type: 'manual',
      cfg: snapshotCfg(snapshot.cfg),
    };
    onUpdateConfig((c) => ({
      ...c,
      versions: [copy, ...(c.versions || [])].slice(0, MAX_VERSIONS + 1),
    }));
    setOpenMenuId(null);
    showToast('Duplicated');
  };

  const handleDelete = (ver: VersionSnapshot) => {
    onUpdateConfig((c) => ({ ...c, versions: (c.versions || []).filter((v) => v.id !== ver.id) }));
    if (previewingVersion?.id === ver.id) onTogglePreview?.(null);
    setOpenMenuId(null);
    showToast('Deleted');
  };

  const handleSaveRename = (id: string) => {
    const name = editName.trim();
    if (!name) {
      showToast('Enter a name');
      return;
    }
    onUpdateConfig((c) => ({
      ...c,
      versions: (c.versions || []).map((v) => (v.id === id ? { ...v, name, note: name } : v)),
    }));
    setEditingVersionId(null);
  };

  const isAutoKind = (v: VersionSnapshot) => v.type === 'auto' || v.type === 'restore';
  const autoCount = versions.filter(isAutoKind).length;

  // Oldest = v1. Numbers stay fixed when auto-saves are hidden, so the order is easy to follow.
  const ordered = useMemo(
    () =>
      versions
        .map((v, idx) => ({ v, t: v.createdAt ?? -idx }))
        .sort((a, b) => b.t - a.t)
        .map((x) => x.v),
    [versions]
  );
  const numberOf = useMemo(() => {
    const m = new Map<string, number>();
    ordered.forEach((v, idx) => m.set(v.id, ordered.length - idx));
    return m;
  }, [ordered]);
  const shown = showAuto ? ordered : ordered.filter((v) => !isAutoKind(v));

  return (
    <div className="vh">
      <div className="rp-h">
        <div className="ic">
          <HistoryIcon size={14} />
        </div>
        <div>
          <h3>Version History</h3>
          <div className="t">Save, preview and restore</div>
        </div>
      </div>

      <div className="rp-b">
        <div className="grp">
          {isCreating ? (
            <div className="vh-new">
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateSnapshot();
                  if (e.key === 'Escape') setIsCreating(false);
                }}
                placeholder="Version name, e.g. Blue final"
                autoFocus
              />
              <div className="vh-new-btns">
                <button className="btn btn-pri" onClick={handleCreateSnapshot}>Save</button>
                <button
                  className="btn btn-sec"
                  onClick={() => {
                    setIsCreating(false);
                    setSnapshotName('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-sec vh-save" onClick={() => setIsCreating(true)}>
              <PlusIcon size={13} />
              <span>Save version</span>
            </button>
          )}
        </div>

        <div className="grp">
          <div className="vh-listhead">
            <span>
              Versions ({shown.length}) <em className="vh-order">· newest first</em>
            </span>
            {autoCount > 0 && (
              <label className="vh-auto-toggle">
                <input type="checkbox" checked={showAuto} onChange={(e) => setShowAuto(e.target.checked)} />
                Show auto
              </label>
            )}
          </div>

          {shown.length === 0 ? (
            <div className="vh-empty">
              {versions.length === 0
                ? 'No versions yet. Your edits are auto-saved here, or save one yourself.'
                : 'No saved versions yet.'}
            </div>
          ) : (
            <div className="vh-list">
              {shown.map((ver) => {
                const isPreviewing = previewingVersion?.id === ver.id;
                const isCurrent = ver.id === sameAsNowId;
                const kind = ver.type === 'auto' ? 'auto' : ver.type === 'restore' ? 'backup' : 'saved';

                if (editingVersionId === ver.id) {
                  return (
                    <div key={ver.id} className="vh-item is-editing">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(ver.id);
                          if (e.key === 'Escape') setEditingVersionId(null);
                        }}
                        autoFocus
                      />
                      <div className="vh-new-btns">
                        <button className="btn btn-pri" onClick={() => handleSaveRename(ver.id)}>Save</button>
                        <button className="btn btn-sec" onClick={() => setEditingVersionId(null)}>Cancel</button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={ver.id} className={`vh-item${isPreviewing ? ' is-previewing' : ''}`}>
                    <div className="vh-row">
                      <span
                        className={`vh-num vh-num--${kind}`}
                        title={kind === 'auto' ? 'Auto-save' : kind === 'backup' ? 'Backup' : 'Saved version'}
                      >
                        v{numberOf.get(ver.id)}
                      </span>
                      <div className="vh-main">
                        <div className="vh-name" title={versionDisplayName(ver)}>
                          {versionDisplayName(ver)}
                        </div>
                        <div className="vh-meta">
                          {isCurrent && <span className="vh-current">Current</span>}
                          <span className={`vh-kind vh-kind--${kind}`}>
                            {kind === 'auto' ? 'Auto' : kind === 'backup' ? 'Backup' : 'Saved'}
                          </span>
                          <span>
                            {ver.timestamp}
                            {kind === 'saved' && ver.user ? ` · ${ver.user}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="vh-menu-wrap">
                        <button
                          type="button"
                          className="vh-icon-btn"
                          aria-label="More options"
                          onClick={() => setOpenMenuId(openMenuId === ver.id ? null : ver.id)}
                        >
                          <MoreDotsIcon size={14} />
                        </button>
                        {openMenuId === ver.id && (
                          <div className="vh-menu" onMouseLeave={() => setOpenMenuId(null)}>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVersionId(ver.id);
                                setEditName(versionDisplayName(ver));
                                setOpenMenuId(null);
                              }}
                            >
                              Rename
                            </button>
                            <button type="button" onClick={() => handleDuplicate(ver)}>Duplicate</button>
                            <button type="button" className="danger" onClick={() => handleDelete(ver)}>Delete</button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="vh-actions">
                      <button
                        type="button"
                        className={isPreviewing ? 'on' : ''}
                        onClick={() => onTogglePreview?.(isPreviewing ? null : ver)}
                        title={isPreviewing ? 'Stop previewing' : 'Show this version in the 3D view'}
                      >
                        <EyeIcon size={12} />
                        {isPreviewing ? 'Viewing' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCompare?.(ver)}
                        title="See what differs from the current scene"
                      >
                        <CompareGlyph />
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() => onRestore?.(ver)}
                        disabled={isCurrent}
                        title={isCurrent ? 'The scene already matches this version' : 'Go back to this version'}
                      >
                        <RotateCcwIcon size={12} />
                        Restore
                      </button>
                    </div>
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

/** Two opposing arrows: "compare". */
const CompareGlyph: React.FC = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 4 3 8l4 4" />
    <path d="M3 8h13" />
    <path d="m17 20 4-4-4-4" />
    <path d="M21 16H8" />
  </svg>
);
