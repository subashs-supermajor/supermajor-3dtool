import React, { useRef, useState, useEffect } from 'react';
import { ModelItem, ProjectItem, SceneConfig, SelectionTarget, LightItem } from '../../types';
import {
  MenuIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  UndoIcon,
  RedoIcon,
  EyeIcon,
  ShareIcon,
  LogOutIcon,
  BoxIcon,
  SunIcon,
  PointLightIcon,
  SpotLightIcon,
  DirectionalLightIcon,
  RectangleLightIcon,
  VideoCameraIcon,
  RotateCwIcon,
  SlidersIcon,
  LayersIcon,
  PinIcon,
  PlayIcon,
  HistoryIcon,
} from '../icons';
import { Menu } from '../common/Menu';
import { SharePopover } from './SharePopover';
import { useStore } from '../../state/store';
import { useAuth } from '../../context/AuthContext';
import {
  publishProjectToS3,
  publishProjectLocally,
  createPublishedSnapshot,
  retryPublishToS3,
  PublishError,
  nextVersion,
  resolveBinary,
} from '../../services/publishService';
import { exportModel, downloadBlob } from '../../services/modelExport';
import { EditorMainMenu, ExportRequest } from './EditorMainMenu';
import { setAutosaveEnabled, useAutosaveEnabled } from '../../utils/autosavePreference';
import { ModelViewerCard } from '../common/ModelViewerCard';
import { syncActiveVariantToConfig } from '../../utils/variantIsolation';
import { Boxes, ChevronDown, Layers3 } from 'lucide-react';

interface EditorHeaderProps {
  model: ModelItem;
  project: ProjectItem;
  config?: SceneConfig;
  selectedTarget?: SelectionTarget;
  validationStatus: {
    errs: number;
    warns: number;
  };
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onBack: () => void;
  onOpenRename: () => void;
  onOpenCategory?: () => void;
  onImportFile?: (file: File) => void;
  onPreview: () => void;
  isPreviewMode?: boolean;
  onExitPreview?: () => void;
  onSelectTarget: (target: SelectionTarget) => void;
  onUpdateConfig?: (updater: (prev: SceneConfig) => SceneConfig) => void;
}

export const EditorHeader: React.FC<EditorHeaderProps> = ({
  model,
  project,
  config,
  selectedTarget,
  validationStatus,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onBack,
  onOpenRename,
  onOpenCategory,
  onImportFile,
  onPreview,
  isPreviewMode = false,
  onExitPreview,
  onSelectTarget,
  onUpdateConfig,
}) => {
  const { duplicateModel, archiveModel, archiveProject, restoreProject, projects: storeProjects, archived: archivedModels, publishProject, updateProjectPublishStatus, setProjectShareToWeb, setProjectPrivateRestrict, updateModel, showToast } = useStore();
  const { currentUser, logout } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [nameMenuOpen, setNameMenuOpen] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const nameBtnRef = useRef<HTMLButtonElement>(null);
  const shareBtnRef = useRef<HTMLButtonElement>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishBtnState, setPublishBtnState] = useState<'idle' | 'publishing' | 'updating' | 'updated_success'>('idle');
  const latestPublishRevisionRef = useRef<number>(
    project.publishedRevision || (parseInt(project.publishedVersion || '0', 10) || 0)
  );
  const [showIconsBar, setShowIconsBar] = useState(true);
  const [lightMenuOpen, setLightMenuOpen] = useState(false);
  const lightDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lightMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (lightDropdownRef.current && !lightDropdownRef.current.contains(e.target as Node)) {
        setLightMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightMenuOpen]);

  const [isShareToWeb, setIsShareToWeb] = useState<boolean>(() => {
    return Boolean(project.shareToWeb);
  });

  useEffect(() => {
    if (project.shareToWeb !== undefined) {
      setIsShareToWeb(project.shareToWeb);
    }
  }, [project.shareToWeb]);

  const [isPrivateRestrictOn, setIsPrivateRestrictOn] = useState<boolean>(() => {
    return Boolean(project.isPrivateRestrictOn);
  });

  useEffect(() => {
    if (project.isPrivateRestrictOn !== undefined) {
      setIsPrivateRestrictOn(Boolean(project.isPrivateRestrictOn));
    }
  }, [project.isPrivateRestrictOn]);

  const isProjectPublished = Boolean(
    project.status === 'published' || project.published === true || project.publishedVersion
  );

  const handleTargetClick = (target: SelectionTarget) => {
    onSelectTarget(target);
  };

  // Account badge (initials) with its Logout menu
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userBtnRef = useRef<HTMLButtonElement>(null);
  const userDisplayName =
    [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ').trim() ||
    currentUser?.username ||
    currentUser?.email ||
    'Account';
  const userInitials = (
    (currentUser?.firstName?.[0] || '') + (currentUser?.lastName?.[0] || '') ||
    (currentUser?.username || currentUser?.email || '?').slice(0, 2)
  ).toUpperCase();

  // Main menu (hamburger button)
  // The project is archived when it has left the project list for the archive.
  const isProjectArchived =
    !(storeProjects || []).some((p) => p.id === project.id) &&
    (archivedModels || []).some((m) => m.pid === project.id);
  const autosaveEnabled = useAutosaveEnabled();
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const mainMenuBtnRef = useRef<HTMLButtonElement>(null);
  const selectedPartNames =
    selectedTarget && (selectedTarget.t === 'material' || selectedTarget.t === 'part') && selectedTarget.id
      ? [selectedTarget.id]
      : [];

  const handleExport = async (req: ExportRequest) => {
    try {
      const variant = config?.variants?.find((v) => v.id === config.activeVariant);
      const isDefaultVariant = !variant || variant.id === config?.variants?.[0]?.id;
      const res = variant && !isDefaultVariant && variant.src
        ? await resolveBinary(model.id, variant.id, variant.src)
        : await resolveBinary(model.id, null, model.src);
      const source = res.blob || (res.url ? await fetch(res.url).then((r) => (r.ok ? r.blob() : null)) : null);
      if (!source) throw new Error('The 3D file for this model could not be found.');
      const { blob, ext } = await exportModel(
        { model: source, materials: config?.materials, variant },
        { ...req, selectedNames: selectedPartNames, hiddenParts: config?.hiddenParts || [] }
      );
      const base = (model.name || 'model').trim().replace(/[\\/:*?"<>|]+/g, '_') || 'model';
      downloadBlob(blob, `${base}.${ext}`);
      showToast(`Exported ${base}.${ext}`);
    } catch (err: any) {
      console.error('[EditorHeader] Export failed:', err);
      showToast(err?.message || 'Export failed.');
    }
  };

  const handleAddLight = (type: 'point' | 'spot' | 'directional' | 'rectangle') => {
    const typeNames: Record<string, string> = {
      point: 'Point Light',
      spot: 'Spot Light',
      directional: 'Directional Light',
      rectangle: 'Rectangle Light',
    };
    const count = (config?.lights || []).filter((l) => l.type === type).length + 1;
    const newId = `${type}_${Date.now()}`;
    const newLight: LightItem = {
      id: newId,
      name: `${typeNames[type]} ${count}`,
      type,
      on: true,
      color: '#ffffff',
      intensity: type === 'rectangle' ? 8 : type === 'directional' ? 2.5 : type === 'spot' ? 7 : 4,
      position: type === 'directional' ? [2, 4, 3] : type === 'spot' ? [0, 3, 2] : type === 'rectangle' ? [0, 2.5, 2] : [1, 2, 1],
      distance: 15,
      decay: 2,
      angle: 45,
      penumbra: 0.25,
      width: 1.5,
      height: 1.0,
      castShadow: true,
    };

    if (onUpdateConfig) {
      onUpdateConfig((c) => ({
        ...c,
        lights: [...(c.lights || []), newLight],
      }));
    }
    onSelectTarget({ t: 'light', id: newId });
    setLightMenuOpen(false);
    showToast(`${typeNames[type]} added`);
  };

  const handleResetToScene = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    onSelectTarget({ t: 'scene' });
  };

  const nameMenuItems = [
    { text: 'Rename', key: 'R', run: () => onOpenRename?.() },
    {
      text: project.cat ? `Category (${project.cat})` : 'Select category…',
      run: () => onOpenCategory?.(),
    },
    { text: 'Duplicate', key: 'D', run: () => duplicateModel(model.id) },
    { text: 'Archive', danger: true, run: () => archiveModel(model.id) },
  ];

  const cleanPublicPath = project.ownerUsername && project.projectSlug
    ? `/${project.ownerUsername}/${project.projectSlug}`
    : (project.publicUrl?.startsWith('/') ? project.publicUrl : `/e/${project.id}`);

  // When hosted, ensure we always use the current hosted origin (window.location.origin)
  const cleanPublicUrl = (() => {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    if (project.ownerUsername && project.projectSlug) {
      return `${origin}/${project.ownerUsername}/${project.projectSlug}`;
    }
    if (project.publicUrl?.startsWith('http://') || project.publicUrl?.startsWith('https://')) {
      try {
        const u = new URL(project.publicUrl);
        return `${origin}${u.pathname}${u.search}`;
      } catch {
        return `${origin}${cleanPublicPath}`;
      }
    }
    const path = project.publicUrl?.startsWith('/') ? project.publicUrl : cleanPublicPath;
    return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
  })();

  const handleRetryPublish = async () => {
    showToast('Retrying upload for sharing…');
    updateProjectPublishStatus(project.id, 'uploading');
    try {
      const { result } = await retryPublishToS3(project.id, currentUser || undefined);
      if (result.revision && latestPublishRevisionRef.current > result.revision) {
        return;
      }
      publishProject(project.id, {
        ...result,
        publishStatus: 'published',
        revision: result.revision,
      });
      showToast('✓ Project is now live and shareable.');
    } catch (err: any) {
      console.error('[EditorHeader] Retry S3 upload failed:', err);
      updateProjectPublishStatus(project.id, 'failed');
      showToast('Sharing upload retry failed. You can try again.');
    }
  };

  const handlePublish = async (openNewTab: boolean = false) => {
    const isUpdate = isProjectPublished;

    setIsPublishing(true);
    setPublishBtnState(isUpdate ? 'updating' : 'publishing');

    // Persist the editor's live config into the store. The active variant's
    // copy of the settings is refreshed too: the published page reads each
    // variant's own scene/lights/materials/camera, and the editor only writes
    // them back when switching variants.
    const publishCfg = config ? syncActiveVariantToConfig(config, config.camera) : undefined;
    if (publishCfg) {
      updateModel(model.id, (prev) => ({ ...prev, cfg: publishCfg, updated: new Date().toISOString() }));
    }

    const projectToPublish: ProjectItem = {
      ...project,
      shareToWeb: true,
      isPrivateRestrictOn: isPrivateRestrictOn,
      models: (project.models || [])
        .filter((m) => m.id === model.id || (m.src && m.src.trim() !== '') || m.mb > 0)
        .map((m) =>
          m.id === model.id ? { ...m, cfg: publishCfg || m.cfg } : m
        ),
    };

    let snapshot;
    try {
      // 1. Construct ONE complete immutable publication snapshot
      snapshot = await createPublishedSnapshot(projectToPublish, currentUser || undefined);
    } catch (snapErr: any) {
      console.error('[EditorHeader] Failed to create snapshot:', snapErr);
      showToast(snapErr?.message || 'Publishing failed. Check model assets.');
      setIsPublishing(false);
      setPublishBtnState('idle');
      return;
    }

    const rev = snapshot.payload.revision || 1;
    latestPublishRevisionRef.current = rev;

    // 2. Phase 1 — Local-first publication: save snapshot to IndexedDB
    try {
      const localRes = await publishProjectLocally(snapshot, currentUser || undefined);

      // Update store state with local result
      publishProject(project.id, {
        ...localRes.result,
        publishStatus: 'uploading',
        revision: rev,
      });

      // Synchronize published cache in sessionStorage and localStorage for instant cross-tab access
      const keys = [
        `sm_published_cache_${project.id}`,
        `published_project::${project.id}`,
        project.projectSlug ? `sm_published_cache_${project.projectSlug}` : '',
        project.projectSlug ? `published_project::${project.projectSlug}` : '',
        project.ownerUsername && project.projectSlug ? `sm_published_cache_${project.ownerUsername}/${project.projectSlug}` : '',
        project.ownerUsername && project.projectSlug ? `published_project::${project.ownerUsername}/${project.projectSlug}` : '',
      ].filter(Boolean);

      keys.forEach((k) => {
        try {
          sessionStorage.setItem(k, JSON.stringify(localRes.payload));
          localStorage.setItem(k, JSON.stringify(localRes.payload));
        } catch { }
      });

      try {
        localStorage.setItem('published_project_last_updated', Date.now().toString());
      } catch { }

      if (openNewTab) {
        const canonicalPath = snapshot.payload.ownerUsername && snapshot.payload.projectSlug
          ? `/${snapshot.payload.ownerUsername}/${snapshot.payload.projectSlug}`
          : `/e/${project.id}`;
        window.open(canonicalPath, '_blank');
      }

      setPublishBtnState('updated_success');
      setTimeout(() => {
        setPublishBtnState('idle');
      }, 2500);
      setIsPublishing(false);
      showToast(isUpdate ? 'All changes updated on this link' : '✓ Project is now live and shareable.');
    } catch (localErr: any) {
      console.error('[EditorHeader] Local publication failed:', localErr);
      showToast('Publishing failed. The project could not be saved locally.');
      setIsPublishing(false);
      setPublishBtnState('idle');
      return;
    }

    // 3. Phase 2 — Background S3 publication (non-blocking)
    publishProjectToS3(snapshot, currentUser || undefined)
      .then(({ result }) => {
        if (result.revision && latestPublishRevisionRef.current > result.revision) {
          return;
        }
        publishProject(project.id, {
          ...result,
          publishStatus: 'published',
          revision: rev,
        });
      })
      .catch((s3Err: any) => {
        console.error('[EditorHeader] Background S3 publication failed:', s3Err);
        updateProjectPublishStatus(project.id, 'failed');
      });
  };

  const handleToggleShareToWeb = async (enabled: boolean) => {
    setIsShareToWeb(enabled);
    setProjectShareToWeb(project.id, enabled);
    if (enabled) {
      await handlePublish(false);
    } else {
      showToast('Share to Web disabled');
    }
  };

  const handleTogglePrivateRestrict = async (enabled: boolean) => {
    setIsPrivateRestrictOn(enabled);
    setProjectPrivateRestrict(project.id, enabled);
    // If the project has public sharing on or is published, update the published snapshot so viewers see the restriction
    if (isShareToWeb || isProjectPublished) {
      await handlePublish(false);
    }
    showToast(
      enabled
        ? 'Private link enabled: Only workspace members can view'
        : 'Private link disabled: Anyone with link can view'
    );
  };

  const handleUpdateAllChanges = async () => {
    await handlePublish(false);
  };

  const renderValidationChip = () => {
    if (validationStatus.errs > 0) {
      return (
        <span className="chip" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>
          {validationStatus.errs} warning{validationStatus.errs > 1 ? 's' : ''}
        </span>
      );
    }
    if (validationStatus.warns > 0) {
      return (
        <span className="chip" style={{ background: 'var(--yellow-bg)', color: 'var(--yellow)' }}>
          {validationStatus.warns} warning{validationStatus.warns > 1 ? 's' : ''}
        </span>
      );
    }
    return (
      <span className="chip" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>
        Validated
      </span>
    );
  };

  return (
    <header className="edtop">
      {/* Left side: Menu hamburger + Left Panel Floating Section Icons */}
      <div className="hdr-left">
        <button
          ref={mainMenuBtnRef}
          className="ib ib-back-projects"
          aria-label="Menu"
          aria-haspopup="menu"
          aria-expanded={mainMenuOpen}
          onClick={() => setMainMenuOpen((open) => !open)}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setShowIconsBar((prev) => !prev);
          }}
          title="Menu"
          style={{
            background: "#C05621",
            color: "#FFFFFF",
            border: "none",
            borderRadius: "0px",
            width: "36px",
            height: "36px",
            padding: "0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <MenuIcon size={20} strokeWidth={1.8} />
        </button>

        {showIconsBar && (
          <div
            className={`hdr-icons-bar ${isPreviewMode ? 'disabled' : ''}`}
            onDoubleClick={isPreviewMode ? undefined : handleResetToScene}
            title={isPreviewMode ? "Editing disabled in Preview mode" : "Double-click to reset to Scene settings"}
            style={isPreviewMode ? { opacity: 0.45, pointerEvents: 'none', cursor: 'not-allowed' } : undefined}
          >
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'scene' ? 'active' : ''}`}
              title="Scene Settings"
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                onSelectTarget({ t: 'scene' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <BoxIcon size={14} />
            </button>
            <div
              ref={lightDropdownRef}
              className={`hdr-icon-combo ${selectedTarget?.t === 'light' ? 'active' : ''}`}
            >
              <button
                type="button"
                className={`hdr-icon-btn ${selectedTarget?.t === 'light' ? 'active' : ''}`}
                title="Lighting"
                disabled={isPreviewMode}
                onClick={() => {
                  if (isPreviewMode) return;
                  handleTargetClick({ t: 'light', id: config?.lights?.[0]?.id || 'ibl' });
                }}
                onDoubleClick={handleResetToScene}
              >
                <SunIcon size={14} />
              </button>
              <button
                type="button"
                className={`hdr-icon-arrow-btn ${lightMenuOpen ? 'open' : ''} ${selectedTarget?.t === 'light' ? 'active' : ''}`}
                title="Light types"
                aria-label="Light types"
                aria-expanded={lightMenuOpen}
                disabled={isPreviewMode}
                onClick={(e) => {
                  if (isPreviewMode) return;
                  e.stopPropagation();
                  setLightMenuOpen((prev) => !prev);
                }}
              >
                <ChevronDownIcon size={9} />
              </button>

              {lightMenuOpen && !isPreviewMode && (
                <div
                  className="light-dropdown-menu"
                  role="menu"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="light-dropdown-item"
                    role="menuitem"
                    onClick={() => handleAddLight('point')}
                  >
                    <span className="light-dropdown-item-ic">
                      <PointLightIcon size={16} />
                    </span>
                    <span className="light-dropdown-item-text">Point Light</span>
                  </button>

                  <button
                    type="button"
                    className="light-dropdown-item"
                    role="menuitem"
                    onClick={() => handleAddLight('spot')}
                  >
                    <span className="light-dropdown-item-ic">
                      <SpotLightIcon size={16} />
                    </span>
                    <span className="light-dropdown-item-text">Spot Light</span>
                  </button>

                  <button
                    type="button"
                    className="light-dropdown-item"
                    role="menuitem"
                    onClick={() => handleAddLight('directional')}
                  >
                    <span className="light-dropdown-item-ic">
                      <DirectionalLightIcon size={16} />
                    </span>
                    <span className="light-dropdown-item-text">Directional Light</span>
                  </button>

                  <button
                    type="button"
                    className="light-dropdown-item"
                    role="menuitem"
                    onClick={() => handleAddLight('rectangle')}
                  >
                    <span className="light-dropdown-item-ic">
                      <RectangleLightIcon size={16} />
                    </span>
                    <span className="light-dropdown-item-text">Area Light</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'view' ? 'active' : ''}`}
              title="Camera Views"
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'view', id: config?.views?.[0]?.id || 'v1' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <VideoCameraIcon size={14} />
            </button>
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'variant' ? 'active' : ''}`}
              title="Color Variants"
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'variant', id: config?.activeVariant || config?.variants?.[0]?.id || 'c1' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <Boxes size={14} />
            </button>
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'material' ? 'active' : ''}`}
              title="PBR Materials"
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'material', id: config?.materials?.[0]?.name || 'Default' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <SlidersIcon size={14} />
            </button>
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'hotspot' ? 'active' : ''}`}
              title="Hotspots & Annotations "
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'hotspot', id: config?.hotspots?.[0]?.id || 'h1' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <PinIcon size={14} />
            </button>
            <button
              type="button"
              className={`hdr-icon-btn ${selectedTarget?.t === 'anim' ? 'active' : ''}`}
              title="Animation"
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'anim' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <PlayIcon size={14} />
            </button>
            <button
              type="button"
              className={`hdr-icon-btn ${['version', 'ar', 'share', 'inspect'].includes(selectedTarget?.t || '') ? 'active' : ''}`}
              title="Version History & Delivery "
              disabled={isPreviewMode}
              onClick={() => {
                if (isPreviewMode) return;
                handleTargetClick({ t: 'version' });
              }}
              onDoubleClick={handleResetToScene}
            >
              <HistoryIcon size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Center of Container: Model Name & Status Pill */}
      <div className="hdr-center">
        <button
          ref={nameBtnRef}
          className="namebtn"
          onClick={() => setNameMenuOpen(true)}
          title="Model actions & rename"
        >
          <span>{model.name}</span>
          <ChevronDownIcon size={11} />
        </button>

        <span
          className={`chip ${isProjectPublished && project.publishStatus !== 'failed' ? 'live' : ''}`}
          style={
            project.publishStatus === 'failed'
              ? { background: 'rgba(231, 76, 60, 0.12)', color: '#e74c3c', borderColor: 'rgba(231, 76, 60, 0.3)' }
              : undefined
          }
        >
          <span className="dot" />
          {project.publishStatus === 'uploading'
            ? 'Uploading for sharing…'
            : project.publishStatus === 'failed'
              ? 'Preview only (Upload failed)'
              : isProjectPublished
                ? (model.status === 'draft' ? 'Draft' : 'Live')
                : 'Draft'}
        </span>

        {project.publishStatus === 'failed' && (
          <button
            type="button"
            className="btn btn-sec"
            style={{
              padding: '2px 8px',
              fontSize: '11px',
              height: '22px',
              color: '#e74c3c',
              borderColor: 'rgba(231, 76, 60, 0.3)',
            }}
            onClick={handleRetryPublish}
            title="Retry uploading to cloud storage for external sharing"
          >
            Retry Upload
          </button>
        )}
      </div>

      {/* Right side: Actions */}
      <div className="hdr-right">
        <button
          className="ib"
          aria-label="Undo"
          disabled={!canUndo}
          onClick={onUndo}
          title={canUndo ? 'Undo (Ctrl+Z)' : 'Nothing to undo'}
          style={{ opacity: canUndo ? 1 : 0.45, cursor: canUndo ? 'pointer' : 'default' }}
        >
          <UndoIcon size={13} />
        </button>

        <button
          className="ib"
          aria-label="Redo"
          disabled={!canRedo}
          onClick={onRedo}
          title={canRedo ? 'Redo (Ctrl+Y)' : 'Nothing to redo'}
          style={{ opacity: canRedo ? 1 : 0.45, cursor: canRedo ? 'pointer' : 'default' }}
        >
          <RedoIcon size={13} />
        </button>
        <button
          ref={userBtnRef}
          type="button"
          className={`hdr-user ${userMenuOpen ? 'active' : ''}`}
          onClick={() => setUserMenuOpen((open) => !open)}
          aria-haspopup="menu"
          aria-expanded={userMenuOpen}
          aria-label={`Account: ${userDisplayName}`}
          title={userDisplayName}
        >
          {currentUser?.avatar ? (
            <img className="hdr-user__avatar" src={currentUser.avatar} alt="" />
          ) : (
            <span className="hdr-user__avatar" aria-hidden="true">{userInitials}</span>
          )}
          <ChevronDown size={12} aria-hidden="true" />
        </button>
        <button
          className={`btn btn-sec ${isPreviewMode ? 'active' : ''}`}
          onClick={isPreviewMode ? (onExitPreview || onPreview) : onPreview}
          title={isPreviewMode ? 'Exit preview' : 'Preview 3D model'}
        >
          <span>{isPreviewMode ? 'Exit Preview' : 'Preview'}</span>
        </button>

        <button
          ref={shareBtnRef}
          className={`btn btn-share ${shareMenuOpen ? 'active' : ''}`}
          onClick={() => setShareMenuOpen((prev) => !prev)}
        >
          <span>Share</span>
        </button>
      </div>

      <Menu
        isOpen={userMenuOpen}
        anchorEl={userBtnRef.current}
        align="right"
        onClose={() => setUserMenuOpen(false)}
        items={[
          { label: userDisplayName },
          { sep: true },
          {
            text: 'Logout',
            icon: <LogOutIcon size={12} />,
            danger: true,
            run: async () => {
              sessionStorage.removeItem('sm_selected_project_id');
              sessionStorage.removeItem('sm_active_model_id');
              await logout();
              showToast('Logged out successfully');
              window.location.assign('/login');
            },
          },
        ]}
      />

      <EditorMainMenu
        isOpen={mainMenuOpen}
        anchorEl={mainMenuBtnRef.current}
        onClose={() => setMainMenuOpen(false)}
        onBackToWorkspace={onBack}
        onVersionHistory={() => handleTargetClick({ t: 'version' })}
        versionHistoryDisabled={isPreviewMode}
        editActions={[
          { text: 'Undo', hint: 'Ctrl Z', disabled: !canUndo, run: () => onUndo?.() },
          { text: 'Redo', hint: 'Ctrl Shift Z', disabled: !canRedo, run: () => onRedo?.() },
          { text: 'Rename', run: () => onOpenRename?.() },
          { text: 'Duplicate', run: () => duplicateModel(model.id) },
          {
            text: 'Archive',
            checked: isProjectArchived,
            run: () => (isProjectArchived ? restoreProject(project.id) : archiveProject(project.id)),
          },
        ]}
        settingsActions={[
          { text: 'Scene settings', disabled: isPreviewMode, run: () => handleTargetClick({ t: 'scene' }) },
          { text: showIconsBar ? 'Hide toolbar' : 'Show toolbar', run: () => setShowIconsBar((v) => !v) },
          { text: 'Autosave', checked: autosaveEnabled, run: () => setAutosaveEnabled(!autosaveEnabled) },
          ...(onOpenCategory ? [{ text: 'Category', run: () => onOpenCategory() }] : []),
        ]}
        onImport={() => fileInputRef.current?.click()}
        onExport={handleExport}
        hasSelection={selectedPartNames.length > 0}
        hasHiddenParts={(config?.hiddenParts || []).length > 0}
      />

      <Menu
        isOpen={nameMenuOpen}
        anchorEl={nameBtnRef.current}
        items={nameMenuItems}
        onClose={() => setNameMenuOpen(false)}
      />

      <SharePopover
        isOpen={shareMenuOpen}
        anchorEl={shareBtnRef.current}
        onClose={() => setShareMenuOpen(false)}
        project={project}
        cleanPublicUrl={cleanPublicUrl}
        isPublishing={isPublishing}
        publishBtnState={publishBtnState}
        onToggleShareToWeb={handleToggleShareToWeb}
        onTogglePrivateRestrict={handleTogglePrivateRestrict}
        onUpdateAllChanges={handleUpdateAllChanges}
        isShareToWeb={isShareToWeb}
        isPrivateRestrictOn={isPrivateRestrictOn}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onImportFile) {
            onImportFile(file);
          }
          e.target.value = '';
        }}
      />
    </header>
  );
};
