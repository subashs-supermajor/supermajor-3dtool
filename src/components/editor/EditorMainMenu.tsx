import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { useStore } from '../../state/store';
import { EXPORT_FORMATS, ExportFormat, ExportOptions, TextureSize } from '../../services/modelExport';

type SubmenuId = 'edit' | 'export' | 'settings' | 'help';

export interface Action {
  text: string;
  hint?: string;
  disabled?: boolean;
  /** Shown as an on/off switch; clicking flips it and keeps the menu open. */
  checked?: boolean;
  hasSubmenu?: boolean;
  submenuKey?: string;
  run?: () => void;
}

const METRIC_UNITS = [
  'Millimeters',
  'Centimeters',
  'Decimeters',
  'Meters',
  'Kilometers',
] as const;

const IMPERIAL_UNITS = [
  'Thou',
  'Inches',
  'Feet',
  'Yards',
  'Miles',
] as const;

export type ExportRequest = Pick<ExportOptions, 'format' | 'textureSize' | 'textureQuality' | 'selectionOnly' | 'allUvMaps' | 'includeHidden'>;

interface EditorMainMenuProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  onBackToWorkspace: () => void;
  onVersionHistory: () => void;
  versionHistoryDisabled?: boolean;
  editActions: Action[];
  settingsActions: Action[];
  onImport: () => void;
  onExport: (req: ExportRequest) => Promise<void>;
  /** Whether a part or material is selected, for "Export selection only". */
  hasSelection: boolean;
  /** Whether the model has parts hidden in the editor. */
  hasHiddenParts: boolean;
}

const SHORTCUTS: Array<[string, string]> = [
  ['Undo', 'Ctrl Z'],
  ['Redo', 'Ctrl Shift Z'],
  ['Fit to view', 'A'],
  ['Pan', 'H'],
  ['Fullscreen', 'F'],
  ['Hide model', 'Ctrl Shift H'],
];

const TEXTURE_SIZES: Array<{ id: TextureSize; label: string }> = [
  { id: 'original', label: 'Original size' },
  { id: 4096, label: '4096 px' },
  { id: 2048, label: '2048 px' },
  { id: 1024, label: '1024 px' },
  { id: 512, label: '512 px' },
];

const Toggle: React.FC<{ id: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }> = ({
  id,
  checked,
  disabled,
  onChange,
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    className={`emm-switch ${checked ? 'on' : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span />
  </button>
);

export const EditorMainMenu: React.FC<EditorMainMenuProps> = ({
  isOpen,
  anchorEl,
  onClose,
  onBackToWorkspace,
  onVersionHistory,
  versionHistoryDisabled,
  editActions,
  settingsActions,
  onImport,
  onExport,
  hasSelection,
  hasHiddenParts,
}) => {
  const { showToast, importUnit, setImportUnit } = useStore();
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: -9999, y: -9999 });
  const [sub, setSub] = useState<SubmenuId | null>(null);
  const [subTop, setSubTop] = useState(0);
  const [nestedSub, setNestedSub] = useState<'importUnits' | string | null>(null);
  const [nestedSubTop, setNestedSubTop] = useState(0);

  const [format, setFormat] = useState<ExportFormat>('glb');
  const [textureSize, setTextureSize] = useState<TextureSize>('original');
  const [textureQuality, setTextureQuality] = useState(100);
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [allUvMaps, setAllUvMaps] = useState(false);
  const [includeHidden, setIncludeHidden] = useState(false);
  const [exporting, setExporting] = useState(false);

  useLayoutEffect(() => {
    if (!isOpen || !anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    setPos({ x: Math.max(0, r.left), y: r.bottom + 6 });
  }, [isOpen, anchorEl]);

  useEffect(() => {
    if (!isOpen) {
      setSub(null);
      setNestedSub(null);
      return;
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || anchorEl?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (nestedSub) setNestedSub(null);
        else if (sub) setSub(null);
        else onClose();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, anchorEl, onClose, sub, nestedSub]);

  if (!isOpen) return null;

  const texturesApply = EXPORT_FORMATS.find((f) => f.id === format)?.textures ?? true;

  // Hover opens a side menu on desktop; click toggles it (touch, keyboard).
  const subProps = (id: SubmenuId) => ({
    'aria-haspopup': 'menu' as const,
    'aria-expanded': sub === id,
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => {
      if (id !== 'export' || sub !== 'export') {
        setSubTop(e.currentTarget.offsetTop);
        setSub(id);
        setNestedSub(null);
      }
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      setSubTop(e.currentTarget.offsetTop);
      setSub(sub === id ? null : id);
      setNestedSub(null);
    },
  });
  // Plain rows close any side menu, except the export panel (it holds a form).
  const plainHover = () => {
    if (sub && sub !== 'export') {
      setSub(null);
      setNestedSub(null);
    }
  };

  const runAndClose = (fn?: () => void) => () => {
    onClose();
    fn?.();
  };

  const handleSelectUnit = (unit: string) => {
    setImportUnit(unit);
    showToast(`Import units: ${unit}`);
    onClose();
  };

  const renderActions = (actions: Action[]) => {
    const nestedSubCalculatedTop = Math.max(0, nestedSubTop - 110);
    const maxTop = typeof window !== 'undefined'
      ? Math.max(0, window.innerHeight - (pos.y + subTop) - 365)
      : nestedSubCalculatedTop;
    const finalNestedTop = Math.min(nestedSubCalculatedTop, maxTop);
    const wouldFlipLeft = typeof window !== 'undefined'
      ? pos.x + 264 + 240 + 165 > window.innerWidth
      : false;

    return (
      <div className="emm-sub" role="menu" style={{ top: subTop }}>
        {actions.map((a) =>
          a.hasSubmenu ? (
            <button
              key={a.text}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={nestedSub === (a.submenuKey || 'importUnits')}
              className={`emm-row ${nestedSub === (a.submenuKey || 'importUnits') ? 'open' : ''}`}
              disabled={a.disabled}
              onMouseEnter={(e) => {
                setNestedSubTop(e.currentTarget.offsetTop);
                setNestedSub(a.submenuKey || 'importUnits');
              }}
              onClick={(e) => {
                setNestedSubTop(e.currentTarget.offsetTop);
                setNestedSub((prev) => (prev === (a.submenuKey || 'importUnits') ? null : (a.submenuKey || 'importUnits')));
              }}
            >
              <span>{a.text}</span>
              <ChevronRight size={10} aria-hidden="true" />
            </button>
          ) : a.checked !== undefined ? (
            <button
              key={a.text}
              type="button"
              role="menuitemcheckbox"
              aria-checked={a.checked}
              className="emm-row"
              disabled={a.disabled}
              onMouseEnter={() => setNestedSub(null)}
              onClick={a.run}
            >
              <span>{a.text}</span>
              <span className={`emm-switch ${a.checked ? 'on' : ''}`} aria-hidden="true">
                <span />
              </span>
            </button>
          ) : (
            <button
              key={a.text}
              type="button"
              role="menuitem"
              className="emm-row"
              disabled={a.disabled}
              onMouseEnter={() => setNestedSub(null)}
              onClick={runAndClose(a.run)}
            >
              <span>{a.text}</span>
              {a.hint && <span className="emm-hint">{a.hint}</span>}
            </button>
          )
        )}

        {nestedSub === 'importUnits' && (
          <div
            className="emm-sub emm-units-sub"
            role="menu"
            aria-label="Import units"
            style={{
              top: finalNestedTop,
              left: wouldFlipLeft ? 'auto' : 'calc(100% + 6px)',
              right: wouldFlipLeft ? 'calc(100% + 6px)' : 'auto',
            }}
          >
            {METRIC_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                role="menuitemradio"
                aria-checked={importUnit === u}
                className={`emm-row ${importUnit === u ? 'open' : ''}`}
                onClick={() => handleSelectUnit(u)}
              >
                <span>{u}</span>
                {importUnit === u && (
                  <Check size={13} style={{ strokeWidth: 2.2, color: 'var(--ink, #1c1b18)' }} />
                )}
              </button>
            ))}
            <div className="emm-units-sep" />
            {IMPERIAL_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                role="menuitemradio"
                aria-checked={importUnit === u}
                className={`emm-row ${importUnit === u ? 'open' : ''}`}
                onClick={() => handleSelectUnit(u)}
              >
                <span>{u}</span>
                {importUnit === u && (
                  <Check size={13} style={{ strokeWidth: 2.2, color: 'var(--ink, #1c1b18)' }} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      await onExport({
        format,
        textureSize,
        textureQuality,
        selectionOnly: selectionOnly && hasSelection,
        allUvMaps,
        includeHidden,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div ref={menuRef} className="emm" style={{ left: pos.x, top: pos.y }} role="menu" aria-label="Main menu">
      <button type="button" className="emm-back" onMouseEnter={plainHover} onClick={runAndClose(onBackToWorkspace)}>
        Back to Workspace
      </button>

      <button
        type="button"
        role="menuitem"
        className="emm-row"
        disabled={versionHistoryDisabled}
        onMouseEnter={plainHover}
        onClick={runAndClose(onVersionHistory)}
      >
        <span>Version History</span>
      </button>
      <button type="button" role="menuitem" className={`emm-row ${sub === 'edit' ? 'open' : ''}`} {...subProps('edit')}>
        <span>Edit</span>
        <ChevronRight size={10} aria-hidden="true" />
      </button>
      <button type="button" role="menuitem" className={`emm-row ${sub === 'export' ? 'open' : ''}`} {...subProps('export')}>
        <span>Export</span>
        <ChevronRight size={10} aria-hidden="true" />
      </button>
      <button type="button" role="menuitem" className="emm-row" onMouseEnter={plainHover} onClick={runAndClose(onImport)}>
        <span>Import</span>
      </button>
      <button type="button" role="menuitem" className={`emm-row ${sub === 'settings' ? 'open' : ''}`} {...subProps('settings')}>
        <span>Settings</span>
        <ChevronRight size={10} aria-hidden="true" />
      </button>
      <button type="button" role="menuitem" className={`emm-row ${sub === 'help' ? 'open' : ''}`} {...subProps('help')}>
        <span>Help</span>
        <ChevronRight size={10} aria-hidden="true" />
      </button>

      {sub === 'edit' && renderActions(editActions)}
      {sub === 'settings' && renderActions(settingsActions)}
      {sub === 'help' && (
        <div className="emm-sub" role="menu" style={{ top: subTop }}>
          <div className="emm-label">Keyboard shortcuts</div>
          {SHORTCUTS.map(([what, keys]) => (
            <div key={what} className="emm-row emm-static">
              <span>{what}</span>
              <span className="emm-hint">{keys}</span>
            </div>
          ))}
        </div>
      )}

      {sub === 'export' && (
        <div className="emm-sub emm-export" style={{ top: subTop }} aria-label="Export">
          <label className="emm-field" htmlFor="emm-format">
            <span>File format</span>
            <select id="emm-format" value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
              {EXPORT_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="emm-field" htmlFor="emm-texsize">
            <span>Texture size</span>
            <select
              id="emm-texsize"
              value={String(textureSize)}
              disabled={!texturesApply}
              onChange={(e) => setTextureSize(e.target.value === 'original' ? 'original' : (Number(e.target.value) as TextureSize))}
            >
              {TEXTURE_SIZES.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="emm-field" htmlFor="emm-quality">
            <span>Texture quality</span>
            <span className="emm-number">
              <input
                id="emm-quality"
                type="number"
                min={10}
                max={100}
                step={5}
                value={textureQuality}
                disabled={!texturesApply}
                onChange={(e) => setTextureQuality(Math.min(100, Math.max(10, Number(e.target.value) || 100)))}
              />
              <span aria-hidden="true">%</span>
            </span>
          </label>
          {!texturesApply && <p className="emm-note">{format.toUpperCase()} files hold shapes only, without textures.</p>}
          <div className="emm-field">
            <label htmlFor="emm-sel">Export selection only</label>
            <Toggle id="emm-sel" checked={selectionOnly && hasSelection} disabled={!hasSelection} onChange={setSelectionOnly} />
          </div>
          <div className="emm-field">
            <label htmlFor="emm-uv">Export all UV maps</label>
            <Toggle id="emm-uv" checked={allUvMaps} onChange={setAllUvMaps} />
          </div>
          <div className="emm-field">
            <label htmlFor="emm-hidden">Export hidden objects</label>
            <Toggle id="emm-hidden" checked={includeHidden && hasHiddenParts} disabled={!hasHiddenParts} onChange={setIncludeHidden} />
          </div>
          <button type="button" className="emm-download" disabled={exporting} onClick={handleDownload}>
            {exporting ? 'Preparing…' : 'Download'}
          </button>
        </div>
      )}
    </div>
  );
};
