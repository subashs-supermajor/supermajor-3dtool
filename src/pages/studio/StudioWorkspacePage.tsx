import React, { useState, useEffect, useRef } from 'react';
import { useAutosaveEnabled } from '../../utils/autosavePreference';
import { isOldDefaultLook } from '../../utils/sceneDefaults';
import { Save } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ModelItem, ProjectItem, SelectionTarget, SceneConfig, HotspotItem, VersionSnapshot, AnimEditState, VariantItem, VariantCameraState } from '../../types';
import { useStore, getDefaultSceneConfig, DEFAULT_SAVED_VIEWS, RECOMMENDED_SCENE_LOOK } from '../../state/store';
import {
  ensureVariantSettings,
  cloneDefaultVariantSettings,
  syncActiveVariantToConfig,
  switchActiveVariantInConfig,
} from '../../utils/variantIsolation';
import { useAuth } from '../../context/AuthContext';
import { Rail } from '../../components/shell/Rail';
import { Sidebar, MainView } from '../../components/shell/Sidebar';
import { AppSidebar } from '../../components/layout/AppSidebar';
import { Header } from '../../components/shell/Header';
import { HomeView } from '../../components/views/HomeView';
import { AllModelsView } from '../../components/views/AllModelsView';
import { ProjectDetailView } from '../../components/views/ProjectDetailView';
import { ArchivedView } from '../../components/views/ArchivedView';
import { TeamView } from '../../components/views/TeamView';
import { SettingsView } from '../../components/views/SettingsView';
import { UploadView } from '../../components/views/UploadView';
import { EditorHeader } from '../../components/editor/EditorHeader';
import { LeftPanel } from '../../components/editor/LeftPanel';
import { Stage } from '../../components/editor/Stage';
import { SceneInspector } from '../../components/editor/right/SceneInspector';
import { LightInspector } from '../../components/editor/right/LightInspector';
import { ViewInspector } from '../../components/editor/right/ViewInspector';
import { VariantInspector } from '../../components/editor/right/VariantInspector';
import { HotspotInspector } from '../../components/editor/right/HotspotInspector';
import { AnimationInspector } from '../../components/editor/right/AnimationInspector';
import { ArInspector } from '../../components/editor/right/ArInspector';
import { ShareInspector } from '../../components/editor/right/ShareInspector';
import { InspectInspector } from '../../components/editor/right/InspectInspector';
import { MaterialInspector } from '../../components/editor/right/MaterialInspector';
import { ScreenshotInspector } from '../../components/editor/right/ScreenshotInspector';
import { VideoExportInspector } from '../../components/editor/right/VideoExportInspector';
import { VersionHistoryInspector } from '../../components/editor/right/VersionHistoryInspector';
import { BottomTimeline } from '../../components/editor/tools/BottomTimeline';
import { VideoExportModal } from '../../components/editor/tools/VideoExportModal';
import { PreviewInspector, SceneDetailedStats } from '../../components/editor/right/PreviewInspector';
import { NewProjectModal } from '../../components/modals/NewProjectModal';
import { RenameModal } from '../../components/modals/RenameModal';
import { CategoryModal } from '../../components/modals/CategoryModal';
import { VersionCompareModal } from '../../components/modals/VersionCompareModal';
import { computeConfigChangeSummary } from '../../utils/versionDiff';
import { isHotspotInScope } from '../../utils/hotspotScope';
import { deleteModelFile, saveModelFile, registerLiveBlob, saveJSONRecord } from '../../services/db/modelStorage';
import { RotateNotice } from '../../components/common/RotateNotice';
import { createDefaultVectaryClip } from '../../utils/animationEngine';
import { Modal } from '../../components/common/Modal';

type AppMode = 'shell' | 'editor';

export const StudioWorkspacePage: React.FC = () => {
  const {
    org,
    setOrg,
    projects,
    budgets,
    findModel,
    findProject,
    renameProject,
    updateProjectCategory,
    updateModel,
    addModelToProject,
    createProject,
    showToast,
    refreshProjects,
    archived,
  } = useStore();

  const { role, currentUser } = useAuth();

  const [selectedKeyframeInfo, setSelectedKeyframeInfo] = useState<any>(null);

  const [searchParams] = useSearchParams();

  const urlProjectId = searchParams.get('projectId') || searchParams.get('p') || searchParams.get('project');
  const urlModelId = searchParams.get('modelId') || searchParams.get('m') || searchParams.get('model');

  // Navigation State (Persisted across refreshes)
  const [appMode, setAppMode] = useState<AppMode>(() => {
    const urlMode = searchParams.get('mode');
    if (urlMode === 'editor' || (urlProjectId && urlModelId && urlMode !== 'shell')) {
      return 'editor';
    }
    const urlView = searchParams.get('view') as MainView | null;
    if (urlView && ['home', 'all', 'archived', 'team', 'settings', 'upload'].includes(urlView)) {
      return 'shell';
    }
    const savedMode = (sessionStorage.getItem('sm_app_mode') as AppMode) || 'editor';
    if (urlProjectId && savedMode !== 'editor') return 'shell';
    return savedMode;
  });
  const [returnMode, setReturnMode] = useState<'shell' | 'editor'>('shell');
  const [currentView, setCurrentView] = useState<MainView>(() => {
    const urlMode = searchParams.get('mode');
    if (urlMode === 'editor') return 'home';
    if (urlProjectId) return 'project';
    const urlView = searchParams.get('view') as MainView | null;
    if (urlView && ['home', 'all', 'archived', 'team', 'settings', 'upload'].includes(urlView)) {
      return urlView;
    }
    return (sessionStorage.getItem('sm_current_view') as MainView) || 'home';
  });
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => {
    if (searchParams.get('new') === 'true') return null;
    if (urlProjectId) return urlProjectId;
    return sessionStorage.getItem('sm_selected_project_id');
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('sm_sidebar_open');
      if (saved !== null) return saved === 'true';
      const legacySaved = localStorage.getItem('sm_studio_sidebar_open');
      return legacySaved !== null ? legacySaved === 'true' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const isNew = searchParams.get('new') === 'true';
    if (isNew) {
      // One sign-in can deliver `new=true` twice within milliseconds (the login
      // page and the /login route guard both redirect; StrictMode re-runs
      // effects). Reuse the project made moments ago rather than a second blank one.
      let created: { projectId: string; modelId: string; at: number } | null = null;
      try {
        created = JSON.parse(sessionStorage.getItem('sm_new_project_created') || 'null');
      } catch {
        created = null;
      }
      if (!created || Date.now() - created.at > 4000) {
        created = { ...createProject('Untitled Project', '', ''), at: Date.now() };
        sessionStorage.setItem('sm_new_project_created', JSON.stringify(created));
      }
      const { projectId, modelId } = created;
      setSelectedProjectId(projectId);
      setActiveModelId(modelId);
      setAppMode('editor');
      sessionStorage.setItem('sm_app_mode', 'editor');
      sessionStorage.setItem('sm_selected_project_id', projectId);
      sessionStorage.setItem('sm_active_model_id', modelId);
      window.history.replaceState({}, '', `/projects?mode=editor&projectId=${projectId}&modelId=${modelId}`);
      return;
    }

    const urlProj = searchParams.get('projectId') || searchParams.get('p') || searchParams.get('project');
    const urlMod = searchParams.get('modelId') || searchParams.get('m') || searchParams.get('model');
    const urlMode = searchParams.get('mode');
    if (urlProj) {
      setSelectedProjectId(urlProj);
      if (urlMod) {
        setActiveModelId(urlMod);
      }
      if (urlMode === 'editor' || (urlMod && urlMode !== 'shell')) {
        setAppMode('editor');
      } else if ((sessionStorage.getItem('sm_app_mode') as AppMode | null) !== 'editor') {
        setCurrentView('project');
        setAppMode('shell');
      }
      return;
    }
    const v = searchParams.get('view') as MainView | null;
    if (v && ['home', 'all', 'archived', 'team', 'settings', 'upload'].includes(v)) {
      setCurrentView(v);
      setSelectedProjectId(null);
      setAppMode('shell');
    }
  }, [searchParams]);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sm_sidebar_open', String(next));
      } catch { }
      return next;
    });
  };

  // Active Model & Editor State
  const [activeModelId, setActiveModelId] = useState<string | null>(() => {
    if (searchParams.get('new') === 'true') return null;
    return urlModelId || sessionStorage.getItem('sm_active_model_id');
  });
  const [editorTarget, setEditorTarget] = useState<SelectionTarget>({ t: 'scene' });
  const [isPlacingHotspot, setIsPlacingHotspot] = useState(false);
  // Direct-manipulation gizmo state for the Animation editor (ephemeral).
  const [animEdit, setAnimEdit] = useState<AnimEditState>({ mode: 'none', nodeId: 'root' });
  const [availableAnimations, setAvailableAnimations] = useState<string[]>([]);
  const [availableMaterials, setAvailableMaterials] = useState<string[]>([]);
  const [editorStats, setEditorStats] = useState({
    mb: 0,
    tris: 0,
    materials: 1,
  });

  // Screenshot Export state — the format/transparency choices and resolution
  // buttons live in the right panel (ScreenshotInspector), but the actual
  // capture must run inside Stage (it needs the live model-viewer/Three.js
  // pipeline). This is the shared channel between the two: the inspector
  // writes format/transparency directly, and "requests" a capture by bumping
  // `screenshotRequest`'s nonce; Stage watches that prop and performs the
  // render, then clears it via onScreenshotRequestHandled.
  const [screenshotFormat, setScreenshotFormat] = useState<'png' | 'webp' | 'jpg' | 'jpeg' | 'svg'>('png');
  const [transparentScreenshot, setTransparentScreenshot] = useState(false);
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);
  const [capturingPresetName, setCapturingPresetName] = useState<string | null>(null);
  const [screenshotRequest, setScreenshotRequest] = useState<{ presetKey: string; nonce: number } | null>(null);

  // 360° Video Export state — same channel pattern as the screenshot export
  // above: the right panel (VideoExportInspector) owns the resolution list
  // and start/stop UI, Stage performs the actual recording and reports its
  // live isRecording/label back up here so the panel can reflect it.
  const [isRecording, setIsRecording] = useState(false);
  const [recordingLabel, setRecordingLabel] = useState<string | null>(null);
  const [videoFormat, setVideoFormat] = useState<'webm' | 'mp4'>('webm');
  const [recordDuration, setRecordDuration] = useState(8);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [videoRecordRequest, setVideoRecordRequest] = useState<{
    action: 'start' | 'stop';
    presetKey?: string;
    nonce: number;
  } | null>(null);

  // Sync navigation & active model to sessionStorage
  React.useEffect(() => {
    sessionStorage.setItem('sm_app_mode', appMode);
    sessionStorage.setItem('sm_current_view', currentView);
    if (selectedProjectId) {
      sessionStorage.setItem('sm_selected_project_id', selectedProjectId);
    } else {
      sessionStorage.removeItem('sm_selected_project_id');
    }
    if (activeModelId) {
      sessionStorage.setItem('sm_active_model_id', activeModelId);
    } else {
      sessionStorage.removeItem('sm_active_model_id');
    }
  }, [appMode, currentView, selectedProjectId, activeModelId]);

  // Modal State
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const newProjectFileInputRef = useRef<HTMLInputElement>(null);
  const lastCreatedRef = useRef<{ projectId: string; modelId: string } | null>(null);
  const [isVideoExportModalOpen, setIsVideoExportModalOpen] = useState(false);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const [renameModalConfig, setRenameModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    initialValue: string;
    onSave: (newName: string) => void;
  }>({
    isOpen: false,
    title: '',
    initialValue: '',
    onSave: () => { },
  });

  const handleNavigate = (view: MainView, projectId: string | null = null) => {
    setCurrentView(view);
    setSelectedProjectId(projectId);
    setAppMode('shell');
  };

  const handleOpenEditor = (modelId: string) => {
    setActiveModelId(modelId);
    setEditorTarget({ t: 'scene' });
    setIsPlacingHotspot(false);
    setIsPreviewMode(false);
    setAppMode('editor');
  };

  const handleImportFile = async (file: File) => {
    if (!file) return;
    const rawName = file.name.replace(/\.[^/.]+$/, '');
    const blobUrl = URL.createObjectURL(file);
    const mb = parseFloat((file.size / (1024 * 1024)).toFixed(2));

    const currentModelId = activeModel?.id || lastCreatedRef.current?.modelId;
    const currentProjectId = activeProject?.id || lastCreatedRef.current?.projectId;

    const existingModelFound = currentModelId ? findModel(currentModelId) : null;
    const existingProjectFound = currentProjectId
      ? findProject(currentProjectId)
      : (projects && projects.length > 0 ? projects[0] : null);

    if (existingModelFound) {
      registerLiveBlob(currentModelId, blobUrl);
      registerLiveBlob(blobUrl, blobUrl);
      await saveModelFile(currentModelId, file);
      updateModel(currentModelId, (m) => {
        const nextCfg = m.cfg ? { ...m.cfg } : getDefaultSceneConfig(blobUrl, rawName, mb);
        // The first model imported into an empty model slot starts with the
        // recommended studio look; re-importing keeps the look already chosen.
        const firstImport = !m.src;
        nextCfg.scene = {
          ...nextCfg.scene,
          ...(firstImport ? RECOMMENDED_SCENE_LOOK : {}),
          ground: true,
          turntable: 0,
          groundOffset: 0,
        };
        // Clear previous model dimensions so the newly imported model computes its true bounds & pivot
        if (nextCfg.ar) {
          delete (nextCfg.ar as any).dims;
        }
        if (nextCfg.camera) {
          nextCfg.camera.target = undefined;
          nextCfg.camera.orbit = '28deg 74deg 120%';
          nextCfg.camera.fov = 29;
        }
        nextCfg.activeViewId = undefined;
        nextCfg.views = DEFAULT_SAVED_VIEWS.map((v) => ({ ...v }));
        nextCfg.hotspots = [];
        nextCfg.activeMaterial = undefined;
        nextCfg.materials = [];
        nextCfg.hiddenParts = [];

        if (nextCfg.variants && nextCfg.variants.length > 0) {
          nextCfg.variants = nextCfg.variants.map((v) =>
            v.id === 'c1' || v.id === 'default'
              ? {
                  ...v,
                  ...(firstImport
                    ? {
                        scene: { ...(v.scene || nextCfg.scene), ...RECOMMENDED_SCENE_LOOK },
                        sceneSettings: { ...(v.sceneSettings || v.scene || nextCfg.scene), ...RECOMMENDED_SCENE_LOOK },
                      }
                    : {}),
                  src: blobUrl,
                  fileName: file.name,
                  mb,
                  camera: { orbit: '28deg 74deg 120%', fov: 29, target: undefined },
                  materials: [],
                  materialSettings: [],
                  hiddenParts: [],
                  activeMaterial: undefined,
                  activeViewId: undefined,
                  views: DEFAULT_SAVED_VIEWS.map((dv) => ({ ...dv })),
                  viewSettings: DEFAULT_SAVED_VIEWS.map((dv) => ({ ...dv })),
                }
              : v
          );
        }
        return {
          ...m,
          name: rawName,
          src: blobUrl,
          mb,
          cfg: nextCfg,
        };
      });

      if (currentProjectId) {
        renameProject(currentProjectId, rawName);
      }
    } else if (existingProjectFound) {
      const nextCfg = getDefaultSceneConfig(blobUrl, rawName, mb);
      nextCfg.scene = {
        ...nextCfg.scene,
        ground: true,
        turntable: 0,
        groundOffset: 0,
      };
      const newModelId = addModelToProject(existingProjectFound.id, {
        name: rawName,
        src: blobUrl,
        status: 'draft',
        mb,
        cfg: nextCfg,
      });
      registerLiveBlob(newModelId, blobUrl);
      registerLiveBlob(blobUrl, blobUrl);
      await saveModelFile(newModelId, file);
      setActiveModelId(newModelId);
      setSelectedProjectId(existingProjectFound.id);
      renameProject(existingProjectFound.id, rawName);
      window.history.replaceState({}, '', `/projects?mode=editor&projectId=${existingProjectFound.id}&modelId=${newModelId}`);
    } else {
      const { projectId: newProjId, modelId: newModelId } = createProject(rawName, '', '', blobUrl, mb);
      registerLiveBlob(newModelId, blobUrl);
      registerLiveBlob(blobUrl, blobUrl);
      await saveModelFile(newModelId, file);
      setSelectedProjectId(newProjId);
      setActiveModelId(newModelId);
      sessionStorage.setItem('sm_app_mode', 'editor');
      sessionStorage.setItem('sm_selected_project_id', newProjId);
      sessionStorage.setItem('sm_active_model_id', newModelId);
      window.history.replaceState({}, '', `/projects?mode=editor&projectId=${newProjId}&modelId=${newModelId}`);
    }

    showToast(`Loaded ${rawName}`);
  };

  const handleCreateNewProject = () => {
    const { projectId, modelId } = createProject('Untitled Project', '', '');
    lastCreatedRef.current = { projectId, modelId };
    window.open(`/projects?mode=editor&projectId=${projectId}&modelId=${modelId}`, '_blank');
  };

  const handleDeleteCurrentModel = () => {
    if (!activeModel) return;
    deleteModelFile(activeModel.id);
    updateModel(activeModel.id, (m) => ({
      ...m,
      src: '',
      mb: 0,
      name: 'Untitled Model',
      cfg: {
        ...m.cfg,
        variants: (m.cfg?.variants || []).map((v) => ({ ...v, src: '', fileName: undefined, mb: 0 })),
      },
    }));
    showToast('Model deleted');
  };

  // Preview Mode is an in-editor state — keeps user in Editing Page with single Preview button toggle
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [sceneDetailedStats, setSceneDetailedStats] = useState<SceneDetailedStats | undefined>(undefined);

  const handlePreview = (modelId: string) => {
    handleOpenEditor(modelId);
    setIsPreviewMode(true);
  };

  // Undo & Redo History Stacks (isolated per variant)
  const [undoStacksByVariant, setUndoStacksByVariant] = useState<Record<string, SceneConfig[]>>({});
  const [redoStacksByVariant, setRedoStacksByVariant] = useState<Record<string, SceneConfig[]>>({});

  // Version History Preview & Compare States
  const [previewingVersion, setPreviewingVersion] = useState<VersionSnapshot | null>(null);
  const [compareVersion, setCompareVersion] = useState<VersionSnapshot | null>(null);

  // Clear undo/redo stacks & version previews when switching active models
  React.useEffect(() => {
    setUndoStacksByVariant({});
    setRedoStacksByVariant({});
    setPreviewingVersion(null);
    setCompareVersion(null);
  }, [activeModelId, appMode]);

  const activeModelFound = activeModelId ? findModel(activeModelId) : null;
  const urlModeParam = searchParams.get('mode');
  const isNewParam = searchParams.get('new') === 'true';

  const activeProject: ProjectItem | null =
    activeModelFound?.project ||
    projects.find((p) => p.id === selectedProjectId) ||
    (selectedProjectId ? findProject(selectedProjectId) : null) ||
    (urlModeParam === 'editor' && selectedProjectId
      ? {
        id: selectedProjectId,
        name: 'Untitled Project',
        desc: '',
        cat: '',
        created: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        tint: 'blue',
        models: activeModelFound?.model ? [activeModelFound.model] : [],
      }
      : null) ||
    (!isNewParam ? projects[0] : null) ||
    (appMode === 'editor' || urlModeParam === 'editor' || isNewParam
      ? {
        id: selectedProjectId || 'p_default',
        name: 'Untitled Project',
        desc: '',
        cat: '',
        created: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        tint: 'blue',
        models: [],
      }
      : null);

  const activeModel: ModelItem | null =
    activeModelFound?.model ||
    (!isNewParam ? activeProject?.models?.[0] : null) ||
    (!isNewParam ? projects[0]?.models?.[0] : null) ||
    (appMode === 'editor' || urlModeParam === 'editor' || isNewParam
      ? {
        id: activeModelId || 'm_default',
        name: 'Untitled',
        src: '',
        status: 'draft',
        mb: 0,
        updated: new Date().toISOString(),
        cfg: getDefaultSceneConfig('', 'Untitled', 0),
      }
      : null);

  // Fallbacks only fill an empty selection. Functional updates matter: the
  // `new=true` effect sets the fresh project in the same commit, and these
  // closures still see null — a plain set would overwrite it with a placeholder.
  React.useEffect(() => {
    if (appMode === 'editor' && !activeModelId && activeModel?.id) {
      setActiveModelId((prev) => prev ?? activeModel.id);
    }
  }, [appMode, activeModelId, activeModel?.id]);

  React.useEffect(() => {
    if (appMode === 'editor' && !selectedProjectId && activeProject?.id) {
      setSelectedProjectId((prev) => prev ?? activeProject.id);
    }
  }, [appMode, selectedProjectId, activeProject?.id]);
  const activeConfig: SceneConfig = React.useMemo(() => {
    if (!activeModel?.cfg) return getDefaultSceneConfig();
    const cfg = ensureVariantSettings(activeModel.cfg);
    if (!activeModel.src && cfg.scene) {
      cfg.scene.ground = false;
    }
    return cfg;
  }, [activeModel?.cfg, activeModel?.src]);

  const activeVarKey = activeConfig.activeVariant || activeConfig.variants?.[0]?.id || 'c1';
  const currentUndoStack = undoStacksByVariant[activeVarKey] || [];
  const currentRedoStack = redoStacksByVariant[activeVarKey] || [];

  // Switching the active model/variant must not leave the right panel showing a
  // hotspot that belongs to a different model. Drop back to the Scene inspector
  // when the selected hotspot is no longer in scope for what's on stage.
  React.useEffect(() => {
    if (editorTarget.t !== 'hotspot') return;
    const h = activeConfig.hotspots.find((x) => x.id === editorTarget.id);
    if (!h || !isHotspotInScope(activeConfig, h, activeModel?.id)) {
      setEditorTarget({ t: 'scene' });
    }
  }, [activeConfig.activeVariant, activeModel?.id]);

  // User requested: "remove all except animation 1. remove in left panel also"
  // Keep only 'Animation 1' in activeModel's createdClips and prune all other clips
  React.useEffect(() => {
    if (!activeModelId || !activeModel) return;
    const currentCfg = activeModel.cfg;
    if (!currentCfg?.animation) return;
    const clips = currentCfg.animation.createdClips || [];
    const hasNonAnim1 = clips.some((c) => c.name !== 'Animation 1');
    if (hasNonAnim1) {
      const anim1 = clips.find((c) => c.name === 'Animation 1') || createDefaultVectaryClip('Animation 1', 4);
      handleUpdateActiveConfig((c) => ({
        ...c,
        animation: {
          ...c.animation,
          activeClipId: anim1.id,
          activeClipType: 'created',
          clip: anim1.name,
          playing: false,
          time: 0,
          createdClips: [anim1],
          markIn: 0,
          markOut: anim1.duration || 4,
          playbackType: 'single',
        },
      }));
    }
  }, [activeModelId, activeModel?.cfg?.animation?.createdClips]);

  // Scenes still on the previous untouched default ("Studio soft" with its
  // standard exposure and shadow) move to the current default look when opened.
  // Anything the user changed is left as it is.
  const lookMigratedRef = React.useRef(new Set<string>());
  React.useEffect(() => {
    if (appMode !== 'editor' || !activeModelId || !activeModel?.cfg) return;
    if (lookMigratedRef.current.has(activeModelId)) return;
    lookMigratedRef.current.add(activeModelId);
    const isOldDefault = isOldDefaultLook;
    const cfg = activeModel.cfg;
    const variantsOld = (cfg.variants || []).some((v) => isOldDefault(v.scene || v.sceneSettings));
    if (!isOldDefault(cfg.scene) && !variantsOld) return;
    updateModel(activeModelId, (prev) => {
      if (!prev.cfg) return prev;
      const c = prev.cfg;
      return {
        ...prev,
        cfg: {
          ...c,
          scene: isOldDefault(c.scene) ? { ...c.scene, ...RECOMMENDED_SCENE_LOOK } : c.scene,
          variants: (c.variants || []).map((v) => {
            const vs = v.scene || v.sceneSettings;
            if (!isOldDefault(vs)) return v;
            const next = { ...vs!, ...RECOMMENDED_SCENE_LOOK };
            return { ...v, scene: next, sceneSettings: { ...next } };
          }),
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMode, activeModelId, activeModel?.cfg]);

  // Debounced Auto-save Engine (Groups related modifications)
  const autoSaveTimerRef = React.useRef<any>(null);
  const lastAutoSavedConfigRef = React.useRef<string>('');
  const autosaveEnabled = useAutosaveEnabled();

  React.useEffect(() => {
    if (appMode !== 'editor' || !activeModelId || !activeModel) return;
    if (previewingVersion) return; // Do not auto-save while in preview mode
    if (!autosaveEnabled) return; // Turned off in the editor's Settings menu

    const currentConfigStr = JSON.stringify(activeConfig);
    if (lastAutoSavedConfigRef.current === currentConfigStr) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(() => {
      if (!activeModelId || !activeModel) return;
      const currentCfg = activeModel.cfg || getDefaultSceneConfig();
      const existingVersions = currentCfg.versions || [];
      const lastSavedVersion = existingVersions[0];

      // Compute if there are meaningful differences
      const changes = computeConfigChangeSummary(lastSavedVersion?.cfg, currentCfg);
      if (changes.length === 0 || (changes.length === 1 && changes[0] === 'Initial project snapshot')) {
        lastAutoSavedConfigRef.current = JSON.stringify(currentCfg);
        return;
      }

      const autoSnapshot: VersionSnapshot = {
        id: 'ver_auto_' + Date.now(),
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          month: 'short',
          day: 'numeric',
        }),
        createdAt: Date.now(),
        user: 'System Auto-save',
        name: `Auto-save: ${changes[0]}`,
        note: `Auto-save: ${changes[0]}`,
        description: changes.join(' · '),
        type: 'auto',
        changeSummary: changes,
        cfg: JSON.parse(JSON.stringify(currentCfg)),
      };

      const updatedVersions = [autoSnapshot, ...existingVersions.slice(0, 30)];

      updateModel(activeModelId, (prev) => ({
        ...prev,
        cfg: {
          ...(prev.cfg || currentCfg),
          versions: updatedVersions,
        },
      }));

      lastAutoSavedConfigRef.current = JSON.stringify(currentCfg);
    }, 6000); // 6-second debounce for grouping related modifications

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [activeConfig, activeModelId, appMode, previewingVersion, autosaveEnabled]);

  // Safety fallback: prevent blank screen if the current active model is
  // archived or removed. Debounced: right after a page refresh, `activeModel`
  // can briefly read as null for a render or two while the store's project
  // data is still settling (it's re-derived from `projects`/`activeModelId`
  // on every render, so it can lag them by a tick), even though `appMode` was
  // correctly resumed as 'editor' from sessionStorage. Firing on that first
  // transient null used to kick a perfectly resumable editor session straight
  // back out to the shell — with nothing to ever switch it back to 'editor'
  // once the data actually arrived. Waiting briefly lets a same-tick/same-
  // frame resolution win; only a model that's STILL missing after that is
  // treated as genuinely archived/removed.
  React.useEffect(() => {
    const isUrlEditor = searchParams.get('mode') === 'editor';
    if (appMode === 'shell' || activeModel || isUrlEditor) return;
    const timer = setTimeout(() => {
      setAppMode('shell');
    }, 800);
    return () => clearTimeout(timer);
  }, [appMode, activeModel, activeModelId, searchParams]);

  // Synchronous Project Flush & Save Engine (guarantees persistence when browser tab closes or navigating away)
  const saveCurrentProjectSync = React.useCallback(() => {
    if (!activeModelId || !activeModel || !activeProject) return;
    // An archived model is kept in the archive (its edits update it there via
    // updateModel); writing it into the project list would un-archive it.
    if ((archived || []).some((m) => m.id === activeModelId)) return;

    let finalCfg = activeConfig;
    const mv: any = document.querySelector('model-viewer#mv');
    if (mv) {
      try {
        const o = mv.getCameraOrbit?.();
        const t = mv.getCameraTarget?.();
        const fov = typeof mv.getFieldOfView === 'function' ? mv.getFieldOfView() : undefined;
        if (o) {
          const orbitStr = `${((o.theta * 180) / Math.PI).toFixed(1)}deg ${((o.phi * 180) / Math.PI).toFixed(1)}deg 120%`;
          const targetStr = t && Number.isFinite(t.y) && t.y !== 0 ? `${t.x}m ${t.y}m ${t.z}m` : undefined;
          finalCfg = {
            ...finalCfg,
            camera: {
              orbit: orbitStr,
              target: targetStr,
              fov: fov ? Math.round(fov) : finalCfg.camera?.fov || 29,
            },
          };
        }
      } catch { }
    }

    const now = new Date().toISOString();
    const updatedModel: ModelItem = {
      ...activeModel,
      updated: now,
      cfg: finalCfg,
    };

    const targetProjId = activeProject.id;
    const targetProjName = activeProject.name || activeModel.name || 'Untitled Project';

    const userKey = currentUser?.id || currentUser?.email || 'guest_user';
    const prefix = `supermajor_${userKey}_`;

    const rawDeleted = localStorage.getItem(prefix + 'deleted_projects');
    const deletedIds = new Set<string>(rawDeleted ? JSON.parse(rawDeleted) : []);
    if (deletedIds.has(targetProjId)) {
      return;
    }

    let projectList: ProjectItem[] = [];
    try {
      const raw = localStorage.getItem(prefix + 'projects');
      if (raw) {
        projectList = JSON.parse(raw);
      }
    } catch { }

    if (!Array.isArray(projectList) || projectList.length === 0) {
      projectList = [...(projects || [])];
    }

    if (deletedIds.size > 0) {
      projectList = projectList.filter((p) => !deletedIds.has(p.id));
    }

    const existingIdx = projectList.findIndex((p) => p.id === targetProjId);
    let updatedProj: ProjectItem;

    if (existingIdx >= 0) {
      const existing = projectList[existingIdx];
      const modelList = existing.models || [];
      const mIdx = modelList.findIndex((m) => m.id === updatedModel.id);
      const newModels = mIdx >= 0
        ? modelList.map((m) => (m.id === updatedModel.id ? updatedModel : m))
        : [updatedModel, ...modelList];

      updatedProj = {
        ...existing,
        name: existing.name || targetProjName,
        updatedAt: now,
        models: newModels,
      };
      projectList[existingIdx] = updatedProj;
    } else {
      updatedProj = {
        ...activeProject,
        name: targetProjName,
        updatedAt: now,
        models: [updatedModel],
      };
      projectList.push(updatedProj);
    }

    try {
      localStorage.setItem(prefix + 'projects', JSON.stringify(projectList));
      localStorage.setItem(`sm_project_${targetProjId}`, JSON.stringify(updatedProj));
      // Notify other open tabs (e.g. Home page) immediately
      localStorage.setItem('sm_projects_updated_time', String(Date.now()));
    } catch (err) {
      console.warn('Failed to save project synchronously to localStorage:', err);
    }

    try {
      saveJSONRecord(prefix + 'projects', projectList).catch(() => { });
    } catch { }

    try {
      window.dispatchEvent(new CustomEvent('sm_projects_updated', { detail: { projectId: targetProjId } }));
    } catch { }
  }, [activeModelId, activeModel, activeProject, activeConfig, currentUser, projects, archived]);

  // Leaving the editor: save, then go Home. With Autosave on there is nothing to
  // confirm, so it happens straight away; otherwise the visitor is asked first.
  const saveAndExit = () => {
    saveCurrentProjectSync();
    refreshProjects();
    showToast('Project saved successfully');
    if (window.opener && window.history.length <= 1) {
      try {
        window.close();
      } catch { }
    }
    handleNavigate('home', null);
  };
  const requestExit = () => {
    if (autosaveEnabled) saveAndExit();
    else setIsExitConfirmOpen(true);
  };

  // Tab Close Confirmation & Auto-Save Listener
  React.useEffect(() => {
    if (appMode !== 'editor' || !activeModelId) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Synchronously flush changes to ensure data is saved if user confirms exit
      saveCurrentProjectSync();

      // Modern standard way to trigger browser leave confirmation modal
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    const handlePageHide = () => {
      saveCurrentProjectSync();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [appMode, activeModelId, saveCurrentProjectSync]);

  const handleUpdateActiveConfig = (updater: (prev: SceneConfig) => SceneConfig) => {
    if (!activeModelId || !activeModel) return;
    const currentCfg = activeModel.cfg ? ensureVariantSettings(activeModel.cfg) : getDefaultSceneConfig();
    const currentActiveVarId = currentCfg.activeVariant || currentCfg.variants?.[0]?.id || 'c1';

    // Current camera snapshot from live <model-viewer> if available
    let liveCamera: VariantCameraState | undefined = undefined;
    const mv: any = document.querySelector('model-viewer#mv');
    if (mv) {
      try {
        const o = mv.getCameraOrbit?.();
        const t = mv.getCameraTarget?.();
        const fov = typeof mv.getFieldOfView === 'function' ? mv.getFieldOfView() : undefined;
        if (o) {
          liveCamera = {
            orbit: `${((o.theta * 180) / Math.PI).toFixed(1)}deg ${((o.phi * 180) / Math.PI).toFixed(1)}deg 120%`,
            target: t && Number.isFinite(t.y) && t.y !== 0 ? `${t.x}m ${t.y}m ${t.z}m` : undefined,
            fov: fov ? Math.round(fov) : undefined,
          };
        }
      } catch { }
    }

    const updatedRaw = updater(currentCfg);

    let finalConfig: SceneConfig;
    if (updatedRaw.activeVariant && updatedRaw.activeVariant !== currentActiveVarId) {
      // Variant switch flow:
      // Persist outgoing variant state -> switch activeVariantId -> load incoming variant's settings
      const baseWithNewVariants = {
        ...currentCfg,
        variants: updatedRaw.variants || currentCfg.variants,
      };
      finalConfig = switchActiveVariantInConfig(baseWithNewVariants, updatedRaw.activeVariant, liveCamera);
    } else {
      // Setting update flow:
      // Record undo step against the active variant
      setUndoStacksByVariant((prev) => ({
        ...prev,
        [currentActiveVarId]: [...(prev[currentActiveVarId] || []).slice(-30), currentCfg],
      }));
      setRedoStacksByVariant((prev) => ({
        ...prev,
        [currentActiveVarId]: [],
      }));

      // Update ONLY the active variant within variants array
      finalConfig = syncActiveVariantToConfig(updatedRaw, liveCamera);
    }

    updateModel(activeModelId, (prev) => ({
      ...prev,
      cfg: finalConfig,
      status: prev.status === 'published' ? 'draft' : prev.status,
    }));
  };

  const handleUndo = () => {
    if (currentUndoStack.length === 0 || !activeModelId || !activeModel) return;
    const previousConfig = currentUndoStack[currentUndoStack.length - 1];
    const newUndoStack = currentUndoStack.slice(0, -1);
    const currentCfg = activeModel.cfg ? ensureVariantSettings(activeModel.cfg) : getDefaultSceneConfig();

    setRedoStacksByVariant((prev) => ({
      ...prev,
      [activeVarKey]: [currentCfg, ...(prev[activeVarKey] || []).slice(0, 30)],
    }));
    setUndoStacksByVariant((prev) => ({
      ...prev,
      [activeVarKey]: newUndoStack,
    }));

    updateModel(activeModelId, (prev) => ({
      ...prev,
      cfg: previousConfig,
    }));
    showToast('Undo');
  };

  const handleRedo = () => {
    if (currentRedoStack.length === 0 || !activeModelId || !activeModel) return;
    const nextConfig = currentRedoStack[0];
    const newRedoStack = currentRedoStack.slice(1);
    const currentCfg = activeModel.cfg ? ensureVariantSettings(activeModel.cfg) : getDefaultSceneConfig();

    setUndoStacksByVariant((prev) => ({
      ...prev,
      [activeVarKey]: [...(prev[activeVarKey] || []).slice(-30), currentCfg],
    }));
    setRedoStacksByVariant((prev) => ({
      ...prev,
      [activeVarKey]: newRedoStack,
    }));

    updateModel(activeModelId, (prev) => ({
      ...prev,
      cfg: nextConfig,
    }));
    showToast('Redo');
  };

  // Keyboard shortcut listener for Undo (Ctrl+Z) and Redo (Ctrl+Y / Ctrl+Shift+Z)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (appMode !== 'editor') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appMode, currentUndoStack, currentRedoStack, activeModelId, activeVarKey]);

  const cat = activeProject?.cat || 'Eyewear';
  const budget = budgets[cat] || 60000;
  const tris = editorStats.tris;
  const mb = editorStats.mb;
  const valErrs = (tris > budget * 2 ? 1 : 0) + (mb > 20 ? 1 : 0);
  const valWarns = (tris > budget && tris <= budget * 2 ? 1 : 0) + (mb > 8 && mb <= 20 ? 1 : 0);

  const getDashboardPath = () => {
    if (role === 'SUPER_ADMIN') return '/super-admin/dashboard';
    if (role === 'ADMIN') return '/admin/dashboard';
    return '/projects';
  };

  const renderRightInspector = () => {
    if (!activeModel || !activeProject) return null;

    if (isPreviewMode) {
      return (
        <PreviewInspector
          model={activeModel}
          config={activeConfig}
          onUpdateConfig={handleUpdateActiveConfig}
          stats={editorStats}
          detailedStats={sceneDetailedStats}
          onExitPreview={() => setIsPreviewMode(false)}
        />
      );
    }

    switch (editorTarget.t) {
      case 'scene':
        return <SceneInspector config={activeConfig} onUpdateConfig={handleUpdateActiveConfig} />;
      case 'light':
        return (
          <LightInspector
            lightId={editorTarget.id}
            config={activeConfig}
            onUpdateConfig={handleUpdateActiveConfig}
            onDeleteLight={(lid) => {
              handleUpdateActiveConfig((c) => ({
                ...c,
                lights: c.lights.filter((l) => l.id !== lid),
              }));
              setEditorTarget({ t: 'light', id: activeConfig.lights[0]?.id || 'l1' });
              showToast('Light removed');
            }}
          />
        );
      case 'view':
        return (
          <ViewInspector
            viewId={editorTarget.id}
            config={activeConfig}
            onUpdateConfig={handleUpdateActiveConfig}
            onDeleteView={(vid) => {
              if (DEFAULT_SAVED_VIEWS.some((dv) => dv.id === vid)) {
                showToast('Fixed views cannot be deleted');
                return;
              }
              handleUpdateActiveConfig((c) => ({
                ...c,
                views: c.views.filter((v) => v.id !== vid),
              }));
              setEditorTarget({ t: 'scene' });
              showToast('View deleted');
            }}
          />
        );
      case 'variant':
        return (
          <VariantInspector
            variantId={editorTarget.id}
            modelId={activeModelId || ''}
            config={activeConfig}
            onUpdateConfig={handleUpdateActiveConfig}
            onDeleteVariant={(varId) => {
              deleteModelFile(varId);
              handleUpdateActiveConfig((c) => {
                const remaining = c.variants.filter((v) => v.id !== varId);
                const nextActive = c.activeVariant === varId ? (remaining[0]?.id || 'Default') : c.activeVariant;
                return {
                  ...c,
                  variants: remaining,
                  activeVariant: nextActive,
                };
              });
              setEditorTarget({ t: 'scene' });
              showToast('Variant deleted');
            }}
          />
        );
      case 'hotspot':
        return (
          <HotspotInspector
            hotspotId={editorTarget.id}
            config={activeConfig}
            onUpdateConfig={handleUpdateActiveConfig}
            onStartPlaceHotspot={() => {
              setIsPlacingHotspot(true);
              showToast('Click anywhere on the 3D model to place a hotspot');
            }}
            onDeleteHotspot={(hid) => {
              handleUpdateActiveConfig((c) => ({
                ...c,
                hotspots: c.hotspots.filter((h) => h.id !== hid),
              }));
              setEditorTarget({ t: 'scene' });
              showToast('Hotspot deleted');
            }}
          />
        );
      case 'anim':
        return (
          <AnimationInspector
            clipName={editorTarget.id || ''}
            config={activeConfig}
            availableAnimations={availableAnimations}
            onUpdateConfig={handleUpdateActiveConfig}
            selectedKeyframeInfo={selectedKeyframeInfo}
            onOpenExportVideo={() => setIsVideoExportModalOpen(true)}
            animEdit={animEdit}
            onChangeAnimEdit={setAnimEdit}
          />
        );
      case 'material':
      case 'part':
        return (
          <MaterialInspector
            materialId={editorTarget.id}
            config={activeConfig}
            availableMaterials={availableMaterials}
            onUpdateConfig={handleUpdateActiveConfig}
            onSelectMaterial={(matName) => {
              setEditorTarget({ t: 'material', id: matName, nonce: Date.now() });
              handleUpdateActiveConfig((c) => ({ ...c, activeMaterial: matName }));
            }}
          />
        );
      case 'version':
        return (
          <VersionHistoryInspector
            config={activeConfig}
            onUpdateConfig={handleUpdateActiveConfig}
            previewingVersion={previewingVersion}
            onTogglePreview={(ver) => setPreviewingVersion(ver)}
            onOpenCompare={(ver) => setCompareVersion(ver)}
          />
        );
      case 'screenshot':
        return (
          <ScreenshotInspector
            format={screenshotFormat}
            onFormatChange={setScreenshotFormat}
            transparent={transparentScreenshot}
            onTransparentChange={setTransparentScreenshot}
            isCapturing={isCapturingScreenshot}
            capturingPresetName={capturingPresetName}
            onCapture={(presetKey) => setScreenshotRequest({ presetKey, nonce: Date.now() })}
          />
        );
      case 'video':
        return (
          <VideoExportInspector
            isRecording={isRecording}
            recordingLabel={recordingLabel}
            format={videoFormat}
            onFormatChange={setVideoFormat}
            duration={recordDuration}
            onDurationChange={setRecordDuration}
            countdownSeconds={countdownSeconds}
            onStart={(presetKey) => setVideoRecordRequest({ action: 'start', presetKey, nonce: Date.now() })}
            onStop={() => setVideoRecordRequest({ action: 'stop', nonce: Date.now() })}
          />
        );
      case 'ar':
        return <ArInspector config={activeConfig} onUpdateConfig={handleUpdateActiveConfig} model={activeModel} project={activeProject} />;
      case 'share':
        return <ShareInspector model={activeModel} config={activeConfig} onUpdateConfig={handleUpdateActiveConfig} />;
      case 'inspect':
        return <InspectInspector model={activeModel} project={activeProject} stats={editorStats} />;
      default:
        return <SceneInspector config={activeConfig} onUpdateConfig={handleUpdateActiveConfig} />;
    }
  };

  return (
    <>
      <RotateNotice />

      <div className="app">
        {/* Workspaces Shell */}
        {appMode === 'shell' && (
          <div className="shell">
            {role === 'ADMIN' || role === 'SUPER_ADMIN' ? (
              <AppSidebar collapsed={!sidebarOpen} onToggle={toggleSidebar} />
            ) : (
              <>
                <Rail currentOrg={org.name} onSelectOrg={(name) => setOrg((prev) => ({ ...prev, name }))} collapsed={!sidebarOpen} />

                <Sidebar
                  currentView={currentView}
                  selectedProjectId={selectedProjectId}
                  onNavigate={handleNavigate}
                  onOpenNewProject={handleCreateNewProject}
                  collapsed={!sidebarOpen}
                  onToggle={toggleSidebar}
                />
              </>
            )}

            <main className="content">
              <Header
                currentView={currentView}
                selectedProjectId={selectedProjectId}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onNavigate={handleNavigate}
                onOpenUpload={() => {
                  setCurrentView('upload');
                  if (!selectedProjectId && projects.length > 0) {
                    setSelectedProjectId(projects[0].id);
                  }
                }}
                onOpenNewProject={handleCreateNewProject}
                sidebarOpen={sidebarOpen}
                onToggleSidebar={toggleSidebar}
              />

              <div className="cbody">
                {currentView === 'home' && !selectedProjectId && (
                  <HomeView
                    searchQuery={searchQuery}
                    onOpenProject={(pid) => {
                      const p = projects.find((proj) => proj.id === pid);
                      if (p && p.models.length > 0) {
                        handleOpenEditor(p.models[0].id);
                      } else {
                        handleNavigate('project', pid);
                      }
                    }}
                    onOpenNewProject={handleCreateNewProject}
                    onOpenUpload={(pid) => {
                      setSelectedProjectId(pid || projects[0]?.id);
                      setCurrentView('upload');
                    }}
                    onOpenAllModels={() => handleNavigate('all', null)}
                    onOpenRenameProject={(proj) => {
                      setRenameModalConfig({
                        isOpen: true,
                        title: 'Rename project',
                        initialValue: proj.name,
                        onSave: (newName) => renameProject(proj.id, newName),
                      });
                    }}
                  />
                )}

                {currentView === 'all' && !selectedProjectId && (
                  <AllModelsView
                    searchQuery={searchQuery}
                    onOpenModel={handleOpenEditor}
                    onPreviewModel={handlePreview}
                  />
                )}

                {currentView === 'project' && selectedProjectId && (
                  <ProjectDetailView
                    projectId={selectedProjectId}
                    searchQuery={searchQuery}
                    onOpenModel={handleOpenEditor}
                    onPreviewModel={handlePreview}
                    onOpenUpload={(pid) => {
                      setSelectedProjectId(pid);
                      setCurrentView('upload');
                    }}
                    onOpenRenameProject={(p) => {
                      setRenameModalConfig({
                        isOpen: true,
                        title: 'Rename project',
                        initialValue: p.name,
                        onSave: (newName) => {
                          renameProject(p.id, newName);
                          showToast('Project renamed');
                        },
                      });
                    }}
                    onNavigateHome={() => handleNavigate('home', null)}
                  />
                )}

                {currentView === 'archived' && (
                  <ArchivedView onOpenModel={handleOpenEditor} onPreviewModel={handlePreview} />
                )}

                {currentView === 'team' && <TeamView />}

                {currentView === 'settings' && <SettingsView />}

                {currentView === 'upload' && (
                  <UploadView
                    targetProjectId={selectedProjectId}
                    onSavedDraft={() => handleNavigate('home', null)}
                    onOpenEditor={(mid) => handleOpenEditor(mid)}
                  />
                )}
              </div>
            </main>
          </div>
        )}

        {/* 3D Editor Studio */}
        {appMode === 'editor' && activeModel && activeProject && (
          <div className="ed">
            <EditorHeader
              model={activeModel}
              project={activeProject}
              config={activeConfig}
              validationStatus={{ errs: valErrs, warns: valWarns }}
              canUndo={currentUndoStack.length > 0}
              canRedo={currentRedoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onBack={requestExit}
              onOpenRename={() => {
                setRenameModalConfig({
                  isOpen: true,
                  title: 'Rename project & model',
                  initialValue: activeModel.name,
                  onSave: (newName) => {
                    updateModel(activeModel.id, (m) => ({ ...m, name: newName }));
                    if (activeProject) {
                      renameProject(activeProject.id, newName);
                    }
                    showToast('Renamed successfully');
                  },
                });
              }}
              onOpenCategory={() => setIsCategoryModalOpen(true)}
              onImportFile={handleImportFile}
              onPreview={() => setIsPreviewMode((prev) => !prev)}
              isPreviewMode={isPreviewMode}
              onExitPreview={() => setIsPreviewMode(false)}
              selectedTarget={editorTarget}
              onSelectTarget={setEditorTarget}
              onUpdateConfig={handleUpdateActiveConfig}
            />

            <div className="edmain">
              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  height: '100%',
                  flexShrink: 0,
                  ...(isPreviewMode ? { opacity: 0.65, userSelect: 'none' } : {}),
                }}
              >
                <LeftPanel
                  config={activeConfig}
                  modelId={activeModel.id}
                  projectName={activeProject?.name}
                  onNavigateToWorkspaces={requestExit}
                  onOpenModel={handleOpenEditor}
                  selectedTarget={editorTarget}
                  availableAnimations={availableAnimations}
                  availableMaterials={availableMaterials}
                  disabled={isPreviewMode}
                  onSelectTarget={(t) => {
                    if (isPreviewMode) return;
                    setEditorTarget(t);
                    setIsPlacingHotspot(false);
                  }}
                  onUpdateConfig={handleUpdateActiveConfig}
                  onToggleLight={(lid) => {
                    if (isPreviewMode) return;
                    handleUpdateActiveConfig((c) => ({
                      ...c,
                      lights: c.lights.map((l) => (l.id === lid ? { ...l, on: !l.on } : l)),
                    }));
                  }}
                  onAddView={() => {
                    if (isPreviewMode) return;
                    const mv: any = document.querySelector('model-viewer#mv');
                    if (mv) {
                      const o = mv.getCameraOrbit();
                      const orbitStr = `${((o.theta * 180) / Math.PI).toFixed(0)}deg ${((o.phi * 180) / Math.PI).toFixed(0)}deg 105%`;
                      const newView = {
                        id: 'v' + Date.now(),
                        name: 'View ' + (activeConfig.views.length + 1),
                        orbit: orbitStr,
                      };
                      handleUpdateActiveConfig((c) => ({
                        ...c,
                        views: [...c.views, newView],
                      }));
                      showToast('View saved from current camera');
                    }
                  }}
                  onAddVariant={() => {
                    if (isPreviewMode) return;
                    const palette = ['#2C55E8', '#D2622F', '#3E8B45', '#C99A18', '#7A4DD6', '#E74C3C', '#34495E'];
                    const newId = 'c' + Date.now();
                    const defaultSettings = cloneDefaultVariantSettings();
                    const newVar: VariantItem = {
                      id: newId,
                      label: `Variant ${activeConfig.variants.length + 1}`,
                      hex: palette[activeConfig.variants.length % palette.length],
                      ...defaultSettings,
                    };
                    handleUpdateActiveConfig((c) => ({
                      ...c,
                      variants: [...c.variants, newVar],
                      activeVariant: newId,
                      activeViewId: undefined,
                    }));
                    setEditorTarget({ t: 'variant', id: newId });
                    showToast('New variant added');
                  }}
                  onDeleteVariant={(varId) => {
                    if (isPreviewMode) return;
                    deleteModelFile(varId);
                    handleUpdateActiveConfig((c) => {
                      const remaining = c.variants.filter((v) => v.id !== varId);
                      const nextActive = c.activeVariant === varId ? (remaining[0]?.id || 'Default') : c.activeVariant;
                      return {
                        ...c,
                        variants: remaining,
                        activeVariant: nextActive,
                      };
                    });
                    setEditorTarget({ t: 'scene' });
                    showToast('Variant deleted');
                  }}
                  onStartPlaceHotspot={() => {
                    if (isPreviewMode) return;
                    setIsPlacingHotspot(true);
                    showToast('Click anywhere on the model to place a hotspot');
                  }}
                />
                {isPreviewMode && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      zIndex: 100,
                      cursor: 'not-allowed',
                      background: 'rgba(255, 255, 255, 0.1)',
                    }}
                    title="Left panel is disabled during Preview mode"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                  />
                )}
              </div>

              <div style={{ flex: 1, position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Live 3D Version Preview Top Banner */}
                {previewingVersion && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '14px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 80,
                      background: 'rgba(17, 17, 17, 0.94)',
                      backdropFilter: 'blur(8px)',
                      color: '#ffffff',
                      padding: '7px 16px',
                      borderRadius: '30px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontSize: '11.5px',
                      border: '1px solid rgba(255,255,255,0.15)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px' }}>👁️</span>
                      <span>
                        Previewing <strong>{previewingVersion.name || previewingVersion.note}</strong> (Read-Only)
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        style={{
                          height: '24px',
                          padding: '0 10px',
                          borderRadius: '12px',
                          border: '1px solid rgba(255,255,255,0.3)',
                          background: 'transparent',
                          color: '#fff',
                          fontSize: '11px',
                          cursor: 'pointer',
                          fontWeight: 500,
                        }}
                        onClick={() => setPreviewingVersion(null)}
                      >
                        Exit Preview
                      </button>

                      <button
                        type="button"
                        style={{
                          height: '24px',
                          padding: '0 12px',
                          borderRadius: '12px',
                          border: 'none',
                          background: '#2563EB',
                          color: '#fff',
                          fontSize: '11px',
                          cursor: 'pointer',
                          fontWeight: 600,
                        }}
                        onClick={() => {
                          const currentUserName = currentUser
                            ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
                            : 'Author';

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
                            name: `Backup before restoring "${previewingVersion.name || previewingVersion.note}"`,
                            note: `Backup before restoring "${previewingVersion.name || previewingVersion.note}"`,
                            description: 'Automatic safety checkpoint created before version restore',
                            type: 'restore',
                            changeSummary: ['Safety checkpoint before rollback'],
                            cfg: JSON.parse(JSON.stringify(activeConfig)),
                          };

                          handleUpdateActiveConfig((c) => ({
                            ...previewingVersion.cfg,
                            versions: [safetyBackup, ...(c.versions || [])],
                          }));

                          setPreviewingVersion(null);
                          showToast(`Restored version: "${previewingVersion.name || previewingVersion.note}"`);
                        }}
                      >
                        Restore This Version
                      </button>
                    </div>
                  </div>
                )}

                {/* 3D Stage Canvas Viewport */}
                <div style={{ flex: 1, position: 'relative', width: '100%', minHeight: 0, overflow: 'hidden', display: 'flex' }}>
                  <Stage
                    model={activeModel}
                    projectName={activeProject?.name}
                    config={previewingVersion ? previewingVersion.cfg : activeConfig}
                    selectedTarget={editorTarget}
                    isPlacingHotspot={isPlacingHotspot}
                    animEdit={animEdit}
                    isPreviewMode={isPreviewMode}
                    onSelectTarget={(t) => {
                      setEditorTarget(t);
                      setIsPlacingHotspot(false);
                    }}
                    onUpdateConfig={handleUpdateActiveConfig}
                    onHotspotCreated={(newHs: HotspotItem) => {
                      const scopedHs: HotspotItem = {
                        ...newHs,
                        variantId: activeConfig.activeVariant,
                        modelId: activeModel?.id,
                      };
                      handleUpdateActiveConfig((c) => ({
                        ...c,
                        hotspots: [...c.hotspots, scopedHs],
                      }));
                      setIsPlacingHotspot(false);
                      setEditorTarget({ t: 'hotspot', id: newHs.id });
                    }}
                    onCancelPlacingHotspot={() => setIsPlacingHotspot(false)}
                    onModelLoaded={(loadedStats) => {
                      setEditorStats({
                        mb: loadedStats.mb,
                        tris: loadedStats.tris,
                        materials: loadedStats.materials,
                      });
                      if (loadedStats.detailedStats) {
                        setSceneDetailedStats(loadedStats.detailedStats);
                      }
                    }}
                    onAvailableAnimationsChange={setAvailableAnimations}
                    onAvailableMaterialsChange={setAvailableMaterials}
                    onImportFile={handleImportFile}
                    onDeleteModel={handleDeleteCurrentModel}
                    screenshotFormat={screenshotFormat}
                    transparentScreenshot={transparentScreenshot}
                    isCapturingScreenshot={isCapturingScreenshot}
                    onScreenshotCaptureStart={(presetName) => {
                      setIsCapturingScreenshot(true);
                      setCapturingPresetName(presetName);
                    }}
                    onScreenshotCaptureEnd={() => {
                      setIsCapturingScreenshot(false);
                      setCapturingPresetName(null);
                    }}
                    screenshotRequest={screenshotRequest}
                    onScreenshotRequestHandled={() => setScreenshotRequest(null)}
                    isRecording={isRecording}
                    recordingLabel={recordingLabel}
                    onRecordingStart={(label) => {
                      setIsRecording(true);
                      setRecordingLabel(label);
                    }}
                    onRecordingEnd={() => {
                      setIsRecording(false);
                      setRecordingLabel(null);
                    }}
                    videoRecordRequest={videoRecordRequest}
                    onVideoRecordRequestHandled={() => setVideoRecordRequest(null)}
                    videoFormat={videoFormat}
                    recordDuration={recordDuration}
                    countdownSeconds={countdownSeconds}
                    onCountdownTick={setCountdownSeconds}
                  />
                </div>

                {/* Bottom Animation Timeline Dock */}
                {editorTarget.t === 'anim' && (
                  <BottomTimeline
                    config={activeConfig}
                    availableAnimations={availableAnimations}
                    onUpdateConfig={handleUpdateActiveConfig}
                    selectedTarget={editorTarget}
                    onSelectTarget={setEditorTarget}
                    onClose={() => setEditorTarget({ t: 'scene' })}
                    onSelectKeyframe={(kf) => setSelectedKeyframeInfo(kf)}
                    onOpenExportVideo={() => setIsVideoExportModalOpen(true)}
                  />
                )}
              </div>

              <aside className="rpanel">{renderRightInspector()}</aside>
            </div>
          </div>
        )}

        {/* Modals & Overlays */}
        <NewProjectModal
          isOpen={newProjectOpen}
          onClose={() => setNewProjectOpen(false)}
          onCreated={(newPid, newModelId) => {
            setSelectedProjectId(newPid);
            if (newModelId) {
              handleOpenEditor(newModelId);
            } else {
              const p = projects.find((proj) => proj.id === newPid);
              if (p && p.models.length > 0) {
                handleOpenEditor(p.models[0].id);
              } else {
                handleNavigate('project', newPid);
              }
            }
          }}
        />

        <RenameModal
          isOpen={renameModalConfig.isOpen}
          title={renameModalConfig.title}
          initialValue={renameModalConfig.initialValue}
          onClose={() => setRenameModalConfig((prev) => ({ ...prev, isOpen: false }))}
          onSave={renameModalConfig.onSave}
        />

        <CategoryModal
          isOpen={isCategoryModalOpen}
          currentCategory={activeProject?.cat || ''}
          categories={Object.keys(budgets)}
          onClose={() => setIsCategoryModalOpen(false)}
          onSave={(newCat) => {
            if (activeProject) {
              updateProjectCategory(activeProject.id, newCat);
            }
          }}
        />

        <input
          ref={newProjectFileInputRef}
          type="file"
          accept=".glb,.gltf"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              handleImportFile(file);
            }
            e.target.value = '';
          }}
        />


        <VersionCompareModal
          isOpen={!!compareVersion}
          onClose={() => setCompareVersion(null)}
          currentConfig={activeConfig}
          compareSnapshot={compareVersion}
          onRestore={(snapshot) => {
            const currentUserName = currentUser
              ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin User'
              : 'Author';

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
              cfg: JSON.parse(JSON.stringify(activeConfig)),
            };

            handleUpdateActiveConfig((c) => ({
              ...snapshot.cfg,
              versions: [safetyBackup, ...(c.versions || [])],
            }));
            setCompareVersion(null);
            showToast(`Restored version: "${snapshot.name || snapshot.note}"`);
          }}
        />

        {/* Video Export Modal */}
        {activeModel && (
          <VideoExportModal
            isOpen={isVideoExportModalOpen}
            onClose={() => setIsVideoExportModalOpen(false)}
            model={activeModel}
            config={activeConfig}
          />
        )}

        {/* Exit & Save Confirmation Modal (only when Autosave is off) */}
        <Modal isOpen={isExitConfirmOpen} onClose={() => setIsExitConfirmOpen(false)} maxWidth={400}>
          <div className="exit-dlg" role="alertdialog" aria-labelledby="exit-dlg-title" aria-describedby="exit-dlg-text">
            <span className="exit-dlg__icon" aria-hidden="true">
              <Save size={18} strokeWidth={1.75} />
            </span>
            <h3 id="exit-dlg-title" className="exit-dlg__title">Exit & Save Project?</h3>
            <p id="exit-dlg-text" className="exit-dlg__text">Your changes will be saved before you return to Home.</p>
            <p className="exit-dlg__hint">Turn on Autosave in Settings to skip this step.</p>
            <div className="exit-dlg__actions">
              <button type="button" className="exit-dlg__btn exit-dlg__btn--secondary" onClick={() => setIsExitConfirmOpen(false)}>
                No, Continue
              </button>
              <button
                type="button"
                className="exit-dlg__btn exit-dlg__btn--primary"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  saveAndExit();
                }}
              >
                Save & Exit
              </button>
            </div>
          </div>
        </Modal>
      </div>
    </>
  );
};
