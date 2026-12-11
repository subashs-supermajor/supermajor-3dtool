import React, { useEffect, useMemo } from 'react';
import { VersionSnapshot, SceneConfig } from '../../types';
import { listVersionDifferences, sceneKey, versionDisplayName } from '../../utils/versionDiff';
import { RotateCcwIcon, CheckCircleIcon, CloseIcon } from '../icons';

interface VersionCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig: SceneConfig;
  compareSnapshot: VersionSnapshot | null;
  onRestore: (snapshot: VersionSnapshot) => void;
}

/**
 * "This version vs. current" list. Shows only the settings that differ,
 * grouped by area, with one Restore action.
 */
export const VersionCompareModal: React.FC<VersionCompareModalProps> = ({
  isOpen,
  onClose,
  currentConfig,
  compareSnapshot,
  onRestore,
}) => {
  const diffs = useMemo(
    () => (compareSnapshot ? listVersionDifferences(compareSnapshot.cfg, currentConfig) : []),
    [compareSnapshot, currentConfig]
  );
  const identical = useMemo(
    () => !!compareSnapshot && sceneKey(compareSnapshot.cfg) === sceneKey(currentConfig),
    [compareSnapshot, currentConfig]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !compareSnapshot) return null;

  const name = versionDisplayName(compareSnapshot);
  const groups = diffs.reduce<Record<string, typeof diffs>>((acc, d) => {
    (acc[d.group] ||= []).push(d);
    return acc;
  }, {});

  return (
    <div className="vcmp-overlay" onClick={onClose}>
      <div
        className="vcmp"
        role="dialog"
        aria-modal="true"
        aria-label="Compare version"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vcmp-head">
          <div className="vcmp-title">
            <h2>Compare</h2>
            <span className={`vcmp-count${!identical ? ' has' : ''}`}>
              {identical
                ? 'No changes'
                : diffs.length
                ? `${diffs.length} change${diffs.length === 1 ? '' : 's'}`
                : 'Minor changes'}
            </span>
          </div>
          <button className="vcmp-x" onClick={onClose} aria-label="Close">
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="vcmp-cols">
          <div className="vcmp-col-spacer" />
          <div>
            <div className="vcmp-col-k">This version</div>
            <div className="vcmp-col-v" title={name}>{name}</div>
            <div className="vcmp-col-m">{compareSnapshot.timestamp}</div>
          </div>
          <div>
            <div className="vcmp-col-k">Current</div>
            <div className="vcmp-col-v">In the editor now</div>
            <div className="vcmp-col-m">&nbsp;</div>
          </div>
        </div>

        <div className="vcmp-body">
          {identical ? (
            <div className="vcmp-empty">
              <CheckCircleIcon size={22} />
              <div>The current scene is the same as this version.</div>
            </div>
          ) : diffs.length === 0 ? (
            <div className="vcmp-empty">
              <div>Only small details differ, such as the saved camera angle.</div>
              <div className="sub">Use Preview to see this version in 3D.</div>
            </div>
          ) : (
            Object.entries(groups).map(([group, items]) => (
              <div key={group} className="vcmp-group">
                <div className="vcmp-group-h">{group}</div>
                {items.map((d, i) => (
                  <div key={i} className="vcmp-row">
                    <div className="vcmp-label">{d.label}</div>
                    <div className="vcmp-val old" title={d.before}>{d.before}</div>
                    <div className="vcmp-val new" title={d.after}>{d.after}</div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="vcmp-foot">
          <button className="btn btn-sec" onClick={onClose}>Close</button>
          <button
            className="btn btn-pri"
            disabled={identical}
            onClick={() => {
              onRestore(compareSnapshot);
              onClose();
            }}
          >
            <RotateCcwIcon size={12} />
            <span>Restore this version</span>
          </button>
        </div>
      </div>
    </div>
  );
};
