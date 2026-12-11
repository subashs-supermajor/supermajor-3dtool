import {
  SceneConfig,
  VariantItem,
  SceneSettings,
  LightItem,
  SavedView,
  MaterialOverride,
  SceneAnimationConfig,
  VariantCameraState,
} from '../types';
import { DEFAULT_SAVED_VIEWS, RECOMMENDED_SCENE_LOOK } from '../state/store';

/**
 * Deep-clone an object or array to ensure no shared references between variants.
 */
export function deepClone<T>(val: T): T {
  if (val === undefined || val === null) return val;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return { ...val } as T;
  }
}

/**
 * Ensures that the standard fixed views (Front, Back, Top, Bottom, Left, Right, Isometric, Three-quarter)
 * are always present for any imported model or variant, in fixed order, while preserving any custom views.
 */
export function ensureFixedViews(views?: SavedView[]): SavedView[] {
  if (!views || views.length === 0) {
    return deepClone(DEFAULT_SAVED_VIEWS);
  }

  // Remove obsolete/boilerplate legacy "Default" view
  const nonDefault = views.filter((v) => v.name !== 'Default');

  // Keep custom user-created views (views not matching any of the 8 fixed view names)
  const customViews = nonDefault.filter(
    (v) => !DEFAULT_SAVED_VIEWS.some((dv) => dv.name.toLowerCase() === v.name.toLowerCase() || dv.id === v.id)
  );

  // Build the fixed 8 views in guaranteed order
  const fixedViews = DEFAULT_SAVED_VIEWS.map((dv) => {
    const existing = nonDefault.find(
      (v) => v.name.toLowerCase() === dv.name.toLowerCase() || v.id === dv.id
    );
    return existing ? { ...dv, orbit: existing.orbit } : deepClone(dv);
  });

  return [...fixedViews, ...customViews];
}

/**
 * Default isolated Scene settings for a variant.
 */
export function getDefaultVariantSceneSettings(): SceneSettings {
  return {
    ...RECOMMENDED_SCENE_LOOK,
    turntable: 0,
    bg: '#f4f3ef',
    mode: 'light',
    fov: 29,
    limits: 'free',
    autoRotate: false,
    ground: true,
    explode: 0,
  };
}

/**
 * Default isolated Lights for a variant.
 */
export function getDefaultVariantLights(): LightItem[] {
  return [
    { id: 'l1', name: 'Environment', type: 'ibl', on: true },
    { id: 'l2', name: 'Contact shadow', type: 'shadow', on: true },
  ];
}

/**
 * Default isolated Views for a variant.
 */
export function getDefaultVariantViews(): SavedView[] {
  return deepClone(DEFAULT_SAVED_VIEWS);
}

/**
 * Default isolated Animation settings for a variant.
 */
export function getDefaultVariantAnimation(): SceneAnimationConfig {
  return {
    clip: null,
    playing: false,
  };
}

/**
 * Produces a brand-new, completely independent set of settings for a variant.
 * Guarantees Variant A ≠ Variant B (no shared references).
 */
export function cloneDefaultVariantSettings(baseCfg?: Partial<SceneConfig>): {
  scene: SceneSettings;
  sceneSettings: SceneSettings;
  lights: LightItem[];
  lightingSettings: LightItem[];
  views: SavedView[];
  viewSettings: SavedView[];
  activeViewId?: string;
  materials: MaterialOverride[];
  materialSettings: MaterialOverride[];
  activeMaterial?: string;
  hiddenParts: string[];
  animation: SceneAnimationConfig;
  animationSettings: SceneAnimationConfig;
  camera?: VariantCameraState;
} {
  const scene = deepClone(baseCfg?.scene || getDefaultVariantSceneSettings());
  const lights = deepClone(baseCfg?.lights || getDefaultVariantLights());
  const views = deepClone(baseCfg?.views || getDefaultVariantViews());
  const animation = deepClone(baseCfg?.animation || getDefaultVariantAnimation());

  return {
    scene,
    sceneSettings: deepClone(scene),
    lights,
    lightingSettings: deepClone(lights),
    views,
    viewSettings: deepClone(views),
    activeViewId: undefined,
    materials: [],
    materialSettings: [],
    activeMaterial: undefined,
    hiddenParts: [],
    animation,
    animationSettings: deepClone(animation),
    camera: { orbit: '28deg 74deg 120%', fov: 29 },
  };
}

/**
 * Ensures all variants in a SceneConfig have their own independent, isolated settings.
 * Handles backward compatibility and migration for existing saved projects.
 */
export function ensureVariantSettings(config: SceneConfig): SceneConfig {
  if (!config) return config;

  const activeVarId = config.activeVariant || config.variants?.[0]?.id || 'c1';
  const existingVariants = config.variants || [];

  if (existingVariants.length === 0) {
    const defaultSettings = cloneDefaultVariantSettings(config);
    return {
      ...config,
      activeVariant: 'c1',
      variants: [
        {
          id: 'c1',
          label: 'Default',
          hex: '#E8E3D7',
          ...defaultSettings,
        },
      ],
    };
  }

  const updatedVariants = existingVariants.map((v) => {
    const hasExistingSettings = !!(v.scene || v.sceneSettings);
    if (hasExistingSettings) {
      // Normalize aliases
      const scene = deepClone(v.scene || v.sceneSettings || getDefaultVariantSceneSettings());
      const lights = deepClone(v.lights || v.lightingSettings || getDefaultVariantLights());
      const views = ensureFixedViews(v.views || v.viewSettings || getDefaultVariantViews());
      const materials = deepClone(v.materials || v.materialSettings || []);
      const animation = deepClone(v.animation || v.animationSettings || getDefaultVariantAnimation());

      return {
        ...v,
        scene,
        sceneSettings: deepClone(scene),
        lights,
        lightingSettings: deepClone(lights),
        views,
        viewSettings: deepClone(views),
        activeViewId: (v.activeViewId && views.some((vw) => vw.id === v.activeViewId)) ? v.activeViewId : undefined,
        materials,
        materialSettings: deepClone(materials),
        hiddenParts: deepClone(v.hiddenParts || []),
        animation,
        animationSettings: deepClone(animation),
      };
    }

    // Migration for legacy variants that lacked individual settings
    if (v.id === activeVarId || v.id === 'c1' || v.id === existingVariants[0]?.id) {
      // Active / default variant gets the current config's settings
      const scene = deepClone(config.scene || getDefaultVariantSceneSettings());
      const lights = deepClone(config.lights || getDefaultVariantLights());
      const views = ensureFixedViews(config.views || getDefaultVariantViews());
      const materials = deepClone(config.materials || []);
      const animation = deepClone(config.animation || getDefaultVariantAnimation());

      return {
        ...v,
        scene,
        sceneSettings: deepClone(scene),
        lights,
        lightingSettings: deepClone(lights),
        views,
        viewSettings: deepClone(views),
        activeViewId: (config.activeViewId && views.some((vw) => vw.id === config.activeViewId)) ? config.activeViewId : undefined,
        materials,
        materialSettings: deepClone(materials),
        activeMaterial: config.activeMaterial,
        hiddenParts: deepClone(config.hiddenParts || []),
        animation,
        animationSettings: deepClone(animation),
        camera: config.camera,
      };
    }

    // Other legacy variants receive a fresh independent clone of default settings
    const defaultSettings = cloneDefaultVariantSettings();
    return {
      ...v,
      ...defaultSettings,
    };
  });

  // Make sure top-level config reflects the active variant's settings
  const activeVar = updatedVariants.find((v) => v.id === activeVarId) || updatedVariants[0];
  const topViews = ensureFixedViews(activeVar.views || activeVar.viewSettings || config.views || getDefaultVariantViews());

  return {
    ...config,
    activeVariant: activeVarId,
    variants: updatedVariants,
    scene: deepClone(activeVar.scene || activeVar.sceneSettings || config.scene || getDefaultVariantSceneSettings()),
    lights: deepClone(activeVar.lights || activeVar.lightingSettings || config.lights || getDefaultVariantLights()),
    views: topViews,
    activeViewId: (activeVar.activeViewId && topViews.some((vw) => vw.id === activeVar.activeViewId))
      ? activeVar.activeViewId
      : (config.activeViewId && topViews.some((vw) => vw.id === config.activeViewId) ? config.activeViewId : undefined),
    materials: deepClone(activeVar.materials || activeVar.materialSettings || config.materials || []),
    activeMaterial: activeVar.activeMaterial ?? config.activeMaterial,
    hiddenParts: deepClone(activeVar.hiddenParts || config.hiddenParts || []),
    animation: deepClone(activeVar.animation || activeVar.animationSettings || config.animation || getDefaultVariantAnimation()),
    camera: activeVar.camera ?? config.camera,
  };
}

/**
 * Synchronizes the top-level editor settings to the active variant in the variants list.
 * Rule: Whenever a setting changes, update ONLY the active variant.
 */
export function syncActiveVariantToConfig(
  config: SceneConfig,
  currentCamera?: VariantCameraState
): SceneConfig {
  const activeVarId = config.activeVariant || config.variants?.[0]?.id || 'c1';

  const updatedVariants = (config.variants || []).map((v) => {
    if (v.id === activeVarId) {
      const scene = deepClone(config.scene);
      const lights = deepClone(config.lights);
      const views = deepClone(config.views);
      const materials = deepClone(config.materials || []);
      const animation = deepClone(config.animation);
      const camera = currentCamera ? deepClone(currentCamera) : v.camera;

      return {
        ...v,
        scene,
        sceneSettings: deepClone(scene),
        lights,
        lightingSettings: deepClone(lights),
        views,
        viewSettings: deepClone(views),
        activeViewId: config.activeViewId,
        materials,
        materialSettings: deepClone(materials),
        activeMaterial: config.activeMaterial,
        hiddenParts: deepClone(config.hiddenParts || []),
        animation,
        animationSettings: deepClone(animation),
        camera,
      };
    }
    return v;
  });

  return {
    ...config,
    variants: updatedVariants,
  };
}

/**
 * Implements the reliable variant switching flow:
 * Current Variant -> Persist current variant state -> Change activeVariantId ->
 * Load selected variant -> Apply selected variant's Scene/Lighting/View/Material/Animation settings.
 */
export function switchActiveVariantInConfig(
  currentConfig: SceneConfig,
  nextVariantId: string,
  currentCamera?: VariantCameraState
): SceneConfig {
  const currentActiveVarId = currentConfig.activeVariant || currentConfig.variants?.[0]?.id || 'c1';

  // 1. Step 1: Persist current variant's state
  const variantsWithSavedActive = (currentConfig.variants || []).map((v) => {
    if (v.id === currentActiveVarId) {
      const scene = deepClone(currentConfig.scene);
      const lights = deepClone(currentConfig.lights);
      const views = deepClone(currentConfig.views);
      const materials = deepClone(currentConfig.materials || []);
      const animation = deepClone(currentConfig.animation);
      const camera = currentCamera ? deepClone(currentCamera) : v.camera;

      return {
        ...v,
        scene,
        sceneSettings: deepClone(scene),
        lights,
        lightingSettings: deepClone(lights),
        views,
        viewSettings: deepClone(views),
        activeViewId: currentConfig.activeViewId,
        materials,
        materialSettings: deepClone(materials),
        activeMaterial: currentConfig.activeMaterial,
        hiddenParts: deepClone(currentConfig.hiddenParts || []),
        animation,
        animationSettings: deepClone(animation),
        camera,
      };
    }
    return v;
  });

  // 2. Step 2: Find target variant
  let targetVariant = variantsWithSavedActive.find((v) => v.id === nextVariantId);

  // If target variant doesn't have its own settings yet, clone clean default settings
  if (targetVariant && !targetVariant.scene && !targetVariant.sceneSettings) {
    const defaultSettings = cloneDefaultVariantSettings();
    targetVariant = {
      ...targetVariant,
      ...defaultSettings,
    };
  }

  // 3. Step 3: Load target variant's settings into top-level config
  const finalVariants = variantsWithSavedActive.map((v) =>
    v.id === nextVariantId ? targetVariant! : v
  );

  const targetScene = deepClone(targetVariant?.scene || targetVariant?.sceneSettings || getDefaultVariantSceneSettings());
  const targetLights = deepClone(targetVariant?.lights || targetVariant?.lightingSettings || getDefaultVariantLights());
  const targetViews = ensureFixedViews(targetVariant?.views || targetVariant?.viewSettings || getDefaultVariantViews());
  const targetMaterials = deepClone(targetVariant?.materials || targetVariant?.materialSettings || []);
  const targetAnimation = deepClone(targetVariant?.animation || targetVariant?.animationSettings || getDefaultVariantAnimation());

  return {
    ...currentConfig,
    activeVariant: nextVariantId,
    variants: finalVariants,
    scene: targetScene,
    lights: targetLights,
    views: targetViews,
    activeViewId: undefined,
    materials: targetMaterials,
    activeMaterial: targetVariant?.activeMaterial,
    hiddenParts: deepClone(targetVariant?.hiddenParts || []),
    animation: targetAnimation,
    camera: { orbit: '28deg 74deg 120%', fov: 29 },
  };
}

/**
 * Resolve effective isolated settings for any variant (used by Preview and Published views).
 */
export function getEffectiveVariantSettings(
  config: SceneConfig,
  variantId?: string
): {
  scene: SceneSettings;
  lights: LightItem[];
  views: SavedView[];
  materials: MaterialOverride[];
  animation: SceneAnimationConfig;
  camera?: VariantCameraState;
  activeViewId?: string;
  activeMaterial?: string;
  hiddenParts: string[];
} {
  const targetId = variantId || config.activeVariant || config.variants?.[0]?.id || 'c1';
  const targetVariant = config.variants?.find((v) => v.id === targetId);

  return {
    scene: targetVariant?.scene || targetVariant?.sceneSettings || config.scene || getDefaultVariantSceneSettings(),
    lights: targetVariant?.lights || targetVariant?.lightingSettings || config.lights || getDefaultVariantLights(),
    views: ensureFixedViews(targetVariant?.views || targetVariant?.viewSettings || config.views || getDefaultVariantViews()),
    materials: targetVariant?.materials || targetVariant?.materialSettings || config.materials || [],
    animation: targetVariant?.animation || targetVariant?.animationSettings || config.animation || getDefaultVariantAnimation(),
    camera: targetVariant?.camera || config.camera,
    activeViewId: targetVariant?.activeViewId ?? config.activeViewId,
    activeMaterial: targetVariant?.activeMaterial ?? config.activeMaterial,
    hiddenParts: targetVariant?.hiddenParts || config.hiddenParts || [],
  };
}

/**
 * Updates the default variant's label to match the model name.
 * When `onlyIfDefault` is true, preserves any custom label the user already set.
 */
export function syncDefaultVariantLabel(
  cfg: SceneConfig | undefined,
  label: string,
  onlyIfDefault = false
): SceneConfig | undefined {
  const trimmed = label.trim();
  if (!cfg?.variants?.length || !trimmed || trimmed === 'Untitled' || trimmed === 'Untitled Model') {
    return cfg;
  }
  return {
    ...cfg,
    variants: cfg.variants.map((v, idx) => {
      const isDefault = v.id === 'c1' || v.id === 'default' || idx === 0;
      if (!isDefault) return v;
      if (onlyIfDefault && v.label && v.label !== 'Default') return v;
      return { ...v, label: trimmed };
    }),
  };
}
