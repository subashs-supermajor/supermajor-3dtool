import React, { useState } from 'react';
import { VersionSnapshot, SceneConfig } from '../../types';
import { computeDetailedConfigDiff, DiffCategory } from '../../utils/versionDiff';
import { RotateCcwIcon, CheckCircleIcon } from '../icons';

interface VersionCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig: SceneConfig;
  compareSnapshot: VersionSnapshot | null;
  onRestore: (snapshot: VersionSnapshot) => void;
}

export const VersionCompareModal: React.FC<VersionCompareModalProps> = ({
  isOpen,
  onClose,
  currentConfig,
  compareSnapshot,
  onRestore,
}) => {
  const [onlyShowChanged, setOnlyShowChanged] = useState(true);

  if (!isOpen || !compareSnapshot) return null;

  const categories: DiffCategory[] = computeDetailedConfigDiff(compareSnapshot.cfg, currentConfig);
  const totalChangesCount = categories.reduce(
    (acc, cat) => acc + cat.items.filter((i) => i.status !== 'unchanged').length,
    0
  );

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        animation: 'fadeIn 0.15s ease',
      }}
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{
          width: '100%',
          maxWidth: '840px',
          maxHeight: '88vh',
          background: 'var(--card-bg, #ffffff)',
          borderRadius: 'var(--r-md, 12px)',
          boxShadow: '0 20px 45px rgba(0,0,0,0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid var(--line)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--line)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg, #fcfcfc)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>⚖️</span>
              <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: 'var(--ink)' }}>
                Compare Project Versions
              </h2>
              <span
                style={{
                  fontSize: '11px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: totalChangesCount > 0 ? 'rgba(59, 130, 246, 0.12)' : 'rgba(0,0,0,0.06)',
                  color: totalChangesCount > 0 ? '#2563EB' : 'var(--ink-3)',
                  fontWeight: 600,
                }}
              >
                {totalChangesCount} difference{totalChangesCount === 1 ? '' : 's'}
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginTop: '2px' }}>
              Comparing <strong>{compareSnapshot.name || compareSnapshot.note}</strong> with <strong>Current Working State</strong>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              border: '1px solid var(--line)',
              background: 'var(--card-bg, #fff)',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
              fontSize: '16px',
              color: 'var(--ink-2)',
            }}
            title="Close"
          >
            ×
          </button>
        </div>

        {/* Comparison Header Bar */}
        <div
          style={{
            padding: '12px 20px',
            background: 'var(--bg-2, #f5f5f5)',
            borderBottom: '1px solid var(--line)',
            display: 'grid',
            gridTemplateColumns: '1fr 40px 1fr auto',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          {/* Left Column: Historical Snapshot */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  fontSize: '9.5px',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  letterSpacing: '.06em',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  background: 'rgba(0,0,0,0.08)',
                  color: 'var(--ink-2)',
                }}
              >
                Snapshot
              </span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>
                {compareSnapshot.name || compareSnapshot.note}
              </span>
            </div>
            <span style={{ fontSize: '10.5px', color: 'var(--ink-3)', marginTop: '2px', fontFamily: 'Space Mono, monospace' }}>
              {compareSnapshot.timestamp} · by {compareSnapshot.user}
            </span>
          </div>

          {/* Center Arrow */}
          <div style={{ textAlign: 'center', fontSize: '13px', color: 'var(--ink-3)' }}>
            ➔
          </div>

          {/* Right Column: Current State */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  fontSize: '9.5px',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  letterSpacing: '.06em',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  background: 'rgba(34, 197, 94, 0.12)',
                  color: '#15803D',
                }}
              >
                Active
              </span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>
                Current Working Draft
              </span>
            </div>
            <span style={{ fontSize: '10.5px', color: 'var(--ink-3)', marginTop: '2px' }}>
              Unsaved changes in active session
            </span>
          </div>

          {/* Toggle filter */}
          <div>
            <button
              className="btn btn-sec"
              style={{
                height: '26px',
                fontSize: '11px',
                padding: '0 10px',
                fontWeight: 500,
                background: onlyShowChanged ? 'var(--ink)' : undefined,
                color: onlyShowChanged ? '#fff' : undefined,
              }}
              onClick={() => setOnlyShowChanged(!onlyShowChanged)}
            >
              {onlyShowChanged ? 'Showing Changed Only' : 'Showing All Settings'}
            </button>
          </div>
        </div>

        {/* Diff Content Scroll Area */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {categories
            .filter((cat) => (onlyShowChanged ? cat.hasChanges : true))
            .map((cat) => {
              const displayItems = onlyShowChanged
                ? cat.items.filter((i) => i.status !== 'unchanged')
                : cat.items;

              if (displayItems.length === 0) return null;

              return (
                <div
                  key={cat.title}
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--r-sm, 8px)',
                    overflow: 'hidden',
                    background: 'var(--card-bg, #fff)',
                  }}
                >
                  {/* Category Header */}
                  <div
                    style={{
                      padding: '8px 14px',
                      background: 'var(--bg, #f8f8f8)',
                      borderBottom: '1px solid var(--line)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>{cat.icon}</span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>
                        {cat.title}
                      </span>
                    </div>
                    {cat.hasChanges ? (
                      <span style={{ fontSize: '10px', fontWeight: 600, color: '#D97706' }}>
                        Modified
                      </span>
                    ) : (
                      <span style={{ fontSize: '10px', color: 'var(--ink-3)' }}>
                        Identical
                      </span>
                    )}
                  </div>

                  {/* Items Table */}
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {displayItems.map((item, idx) => {
                      const isChanged = item.status !== 'unchanged';
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '200px 1fr 1fr',
                            gap: '12px',
                            padding: '9px 14px',
                            fontSize: '11.5px',
                            borderBottom: idx < displayItems.length - 1 ? '1px solid var(--line)' : 'none',
                            background: isChanged ? 'rgba(245, 158, 11, 0.03)' : 'transparent',
                            alignItems: 'center',
                          }}
                        >
                          {/* Label */}
                          <div style={{ fontWeight: 500, color: 'var(--ink-2)' }}>
                            {item.label}
                          </div>

                          {/* Before Value */}
                          <div
                            style={{
                              padding: '4px 8px',
                              borderRadius: '4px',
                              background: isChanged ? 'rgba(239, 68, 68, 0.08)' : 'rgba(0,0,0,0.02)',
                              color: isChanged ? '#B91C1C' : 'var(--ink-3)',
                              fontFamily: 'Space Mono, monospace',
                              fontSize: '11px',
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.before}
                          </div>

                          {/* After Value */}
                          <div
                            style={{
                              padding: '4px 8px',
                              borderRadius: '4px',
                              background: isChanged ? 'rgba(34, 197, 94, 0.10)' : 'rgba(0,0,0,0.02)',
                              color: isChanged ? '#15803D' : 'var(--ink-3)',
                              fontFamily: 'Space Mono, monospace',
                              fontSize: '11px',
                              wordBreak: 'break-word',
                              fontWeight: isChanged ? 600 : 400,
                            }}
                          >
                            {item.after}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

          {totalChangesCount === 0 && (
            <div
              style={{
                padding: '40px 20px',
                textAlign: 'center',
                color: 'var(--ink-3)',
                fontSize: '12px',
              }}
            >
              <CheckCircleIcon size={24} style={{ margin: '0 auto 8px', color: '#16A34A' }} />
              <div>No differences found. The current working draft matches this snapshot exactly.</div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--line)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg, #fcfcfc)',
          }}
        >
          <button
            className="btn btn-sec"
            style={{ height: '32px', fontSize: '11.5px', padding: '0 14px' }}
            onClick={onClose}
          >
            Close Comparison
          </button>

          <button
            className="btn btn-pri"
            style={{
              height: '32px',
              fontSize: '11.5px',
              padding: '0 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
            onClick={() => {
              onRestore(compareSnapshot);
              onClose();
            }}
          >
            <RotateCcwIcon size={12} />
            <span>Restore Version ({compareSnapshot.name || compareSnapshot.note})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
