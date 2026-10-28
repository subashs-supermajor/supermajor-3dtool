import React, { useRef, useState } from 'react';
import { SceneConfig, LightItem } from '../../../types';
import {
  SunIcon,
  ShadowIcon,
  PointLightIcon,
  SpotLightIcon,
  DirectionalLightIcon,
  RectangleLightIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  TrashIcon,
} from '../../icons';
import { ENVS } from '../../../state/store';
import { Flyout } from '../../common/Flyout';
import { EnvironmentLibraryPicker } from '../../common/EnvironmentLibraryPicker';
import { ColorPickerPanel } from '../../common/ColorPickerPanel';

interface LightInspectorProps {
  lightId: string;
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  onDeleteLight?: (id: string) => void;
}

export const LightInspector: React.FC<LightInspectorProps> = ({
  lightId,
  config,
  onUpdateConfig,
  onDeleteLight,
}) => {
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [colorFlyoutOpen, setColorFlyoutOpen] = useState(false);
  const presetBtnRef = useRef<HTMLButtonElement>(null);
  const colorBtnRef = useRef<HTMLButtonElement>(null);

  const light = config.lights.find((l) => l.id === lightId) || config.lights[0];
  const s = config.scene;
  const currentEnv = ENVS.find((e) => e.id === s.envId) || ENVS[0];

  const updateLight = (partial: Partial<LightItem>) => {
    onUpdateConfig((c) => ({
      ...c,
      lights: c.lights.map((l) => (l.id === light.id ? { ...l, ...partial } : l)),
    }));
  };

  // 1. Image-based light (Environment)
  if (light.type === 'ibl') {
    return (
      <div>
        <div className="rp-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="ic">
              <SunIcon size={14} />
            </div>
            <div>
              <h3>{light.name}</h3>
              <div className="t">Image-based light</div>
            </div>
          </div>
        </div>

        <div className="rp-b">
          <div className="grp">
            <button
              ref={presetBtnRef}
              className="prow"
              onClick={() => setFlyoutOpen(true)}
            >
              <span className="nm">Preset</span>
              <span className="val" style={{ color: 'var(--ink-3)' }}>
                {currentEnv.n}
              </span>
              <span className="pv" style={{ background: currentEnv.b }} />
              <span className="cv">
                <ChevronRightIcon size={13} />
              </span>
            </button>

            <div className="prow">
              <span className="nm">Enabled</span>
              <button
                className={`tg ${light.on ? 'on' : ''}`}
                role="switch"
                aria-checked={light.on}
                onClick={() => updateLight({ on: !light.on })}
              />
            </div>
          </div>

          <div className="grp">
            <div className="row">
              <span className="lbl">Exposure</span>
              <span className="val">{s.exposure.toFixed(2)} EV</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2"
              step="0.01"
              value={s.exposure}
              onChange={(e) =>
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, exposure: Number(e.target.value) },
                }))
              }
            />

            <div className="row" style={{ marginTop: '12px' }}>
              <span className="lbl">Turntable</span>
              <span className="val">{s.turntable}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="360"
              value={s.turntable}
              onChange={(e) =>
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, turntable: Number(e.target.value) },
                }))
              }
            />
            <div className="hint" style={{ marginTop: '6px' }}>
              Rotates the model against fixed lighting.
            </div>
          </div>
        </div>

        <Flyout
          isOpen={flyoutOpen}
          anchorEl={presetBtnRef.current}
          className="flyout-env"
          onClose={() => setFlyoutOpen(false)}
        >
          <div className="fy-b">
            <div className="gh" style={{ marginBottom: '8px' }}>
              Environment Presets
            </div>
            <EnvironmentLibraryPicker
              activeId={s.envId}
              onSelect={(id) =>
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, envId: id },
                }))
              }
            />
          </div>
        </Flyout>
      </div>
    );
  }

  // 2. Contact Shadow Inspector
  if (light.type === 'shadow') {
    const isShadowActive = s.shadow && light.on;
    const shadowColor = light.color || s.shadowColor || '#000000';
    return (
      <div>
        <div className="rp-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="ic">
              <ShadowIcon size={14} />
            </div>
            <div>
              <h3>{light.name}</h3>
              <div className="t">Contact shadow</div>
            </div>
          </div>
        </div>

        <div className="rp-b">
          <div className="grp">
            <div className="prow">
              <span className="nm">Enabled</span>
              <button
                className={`tg ${isShadowActive ? 'on' : ''}`}
                role="switch"
                aria-checked={isShadowActive}
                onClick={() => {
                  const nextOn = !isShadowActive;
                  onUpdateConfig((c) => ({
                    ...c,
                    scene: { ...c.scene, shadow: nextOn },
                    lights: c.lights.map((l) => (l.id === light.id ? { ...l, on: nextOn } : l)),
                  }));
                }}
              />
            </div>

            <button
              ref={colorBtnRef}
              className="prow"
              onClick={() => setColorFlyoutOpen(true)}
              style={{ marginTop: '4px' }}
            >
              <span className="nm">Color</span>
              <span
                className="val"
                style={{
                  color: 'var(--ink-2)',
                  fontFamily: 'Space Mono, monospace',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                {shadowColor}
              </span>
              <span
                className="pv"
                style={{
                  background: shadowColor,
                  border: '1px solid var(--line-2)',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                }}
              />
              <span className="cv">
                <ChevronRightIcon size={13} />
              </span>
            </button>

            <div className="row" style={{ marginTop: '12px' }}>
              <span className="lbl">Intensity</span>
              <span className="val">{(s.shadowIntensity ?? 1.0).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="2"
              step="0.05"
              value={s.shadowIntensity ?? 1.0}
              onChange={(e) =>
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, shadowIntensity: Number(e.target.value) },
                }))
              }
            />

            <div className="row" style={{ marginTop: '10px' }}>
              <span className="lbl">Softness</span>
              <span className="val">{s.softness.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={s.softness}
              onChange={(e) =>
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, softness: Number(e.target.value) },
                }))
              }
            />

            <div className="prow" style={{ marginTop: '10px' }}>
              <span className="nm">Ground plane</span>
              <button
                className={`tg ${s.ground ? 'on' : ''}`}
                role="switch"
                aria-checked={s.ground}
                onClick={() =>
                  onUpdateConfig((c) => ({
                    ...c,
                    scene: { ...c.scene, ground: !c.scene.ground },
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* Shadow Color Picker Flyout */}
        <Flyout
          isOpen={colorFlyoutOpen}
          anchorEl={colorBtnRef.current}
          className="flyout-env"
          onClose={() => setColorFlyoutOpen(false)}
        >
          <div className="fy-b">
            <div className="gh" style={{ marginBottom: '8px' }}>
              Shadow Color
            </div>
            <ColorPickerPanel
              value={shadowColor}
              onChange={(hex) => {
                onUpdateConfig((c) => ({
                  ...c,
                  scene: { ...c.scene, shadowColor: hex },
                  lights: c.lights.map((l) => (l.id === light.id ? { ...l, color: hex } : l)),
                }));
              }}
            />
          </div>
        </Flyout>
      </div>
    );
  }

  // 3. Custom Lights: Point Light, Spot Light, Directional Light, Rectangle Light
  const getLightIcon = () => {
    switch (light.type) {
      case 'point':
        return <PointLightIcon size={14} />;
      case 'spot':
        return <SpotLightIcon size={14} />;
      case 'directional':
        return <DirectionalLightIcon size={14} />;
      case 'rectangle':
        return <RectangleLightIcon size={14} />;
      default:
        return <SunIcon size={14} />;
    }
  };

  const getLightTypeTitle = () => {
    switch (light.type) {
      case 'point':
        return 'Point light source';
      case 'spot':
        return 'Spot light cone';
      case 'directional':
        return 'Directional parallel light';
      case 'rectangle':
        return 'Rectangle area light';
      default:
        return 'Light source';
    }
  };

  const posX = light.position?.[0] ?? (light.type === 'directional' ? 2 : light.type === 'rectangle' ? 0 : 1);
  const posY = light.position?.[1] ?? (light.type === 'directional' ? 4 : light.type === 'spot' ? 3 : 2);
  const posZ = light.position?.[2] ?? (light.type === 'directional' ? 3 : light.type === 'spot' ? 2 : 1);

  return (
    <div>
      <div className="rp-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="ic" style={{ color: 'var(--accent, #c05621)' }}>
            {getLightIcon()}
          </div>
          <div>
            <h3>{light.name}</h3>
            <div className="t">{getLightTypeTitle()}</div>
          </div>
        </div>
        <button
          type="button"
          title="Delete this light"
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: 'var(--ink-3)',
            borderRadius: '4px',
          }}
          onClick={() => {
            if (onDeleteLight) {
              onDeleteLight(light.id);
            } else {
              onUpdateConfig((c) => ({
                ...c,
                lights: c.lights.filter((l) => l.id !== light.id),
              }));
            }
          }}
        >
          <TrashIcon size={14} />
        </button>
      </div>

      <div className="rp-b">
        {/* General Settings: Enabled, Color, Intensity */}
        <div className="grp">
          <div className="prow">
            <span className="nm">Enabled</span>
            <button
              className={`tg ${light.on ? 'on' : ''}`}
              role="switch"
              aria-checked={light.on}
              onClick={() => updateLight({ on: !light.on })}
            />
          </div>

          <button
            ref={colorBtnRef}
            className="prow"
            onClick={() => setColorFlyoutOpen(true)}
            style={{ marginTop: '4px' }}
          >
            <span className="nm">Color</span>
            <span
              className="val"
              style={{
                color: 'var(--ink-2)',
                fontFamily: 'Space Mono, monospace',
                fontSize: '11px',
                textTransform: 'uppercase',
              }}
            >
              {light.color || '#FFFFFF'}
            </span>
            <span
              className="pv"
              style={{
                background: light.color || '#FFFFFF',
                border: '1px solid var(--line-2)',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
              }}
            />
            <span className="cv">
              <ChevronRightIcon size={13} />
            </span>
          </button>

          <div className="row" style={{ marginTop: '12px' }}>
            <span className="lbl">Intensity</span>
            <span className="val">{(light.intensity ?? (light.type === 'rectangle' ? 8 : 4)).toFixed(1)}</span>
          </div>
          <input
            type="range"
            min="0"
            max={light.type === 'rectangle' ? '30' : '20'}
            step="0.1"
            value={light.intensity ?? (light.type === 'rectangle' ? 8 : 4)}
            onChange={(e) => updateLight({ intensity: Number(e.target.value) })}
          />

          {light.type !== 'rectangle' && (
            <div className="prow" style={{ marginTop: '10px' }}>
              <span className="nm">Cast shadow</span>
              <button
                className={`tg ${light.castShadow !== false ? 'on' : ''}`}
                role="switch"
                aria-checked={light.castShadow !== false}
                onClick={() => updateLight({ castShadow: light.castShadow === false })}
              />
            </div>
          )}
        </div>

        {/* 3D Position Coordinates */}
        <div className="grp">
          <div className="gh" style={{ marginBottom: '8px' }}>
            Position in Scene
          </div>

          <div className="row">
            <span className="lbl">Position X (Left / Right)</span>
            <span className="val">{posX.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="-6"
            max="6"
            step="0.05"
            value={posX}
            onChange={(e) => updateLight({ position: [Number(e.target.value), posY, posZ] })}
          />

          <div className="row" style={{ marginTop: '10px' }}>
            <span className="lbl">Position Y (Height)</span>
            <span className="val">{posY.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="-2"
            max="8"
            step="0.05"
            value={posY}
            onChange={(e) => updateLight({ position: [posX, Number(e.target.value), posZ] })}
          />

          <div className="row" style={{ marginTop: '10px' }}>
            <span className="lbl">Position Z (Front / Back)</span>
            <span className="val">{posZ.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="-6"
            max="6"
            step="0.05"
            value={posZ}
            onChange={(e) => updateLight({ position: [posX, posY, Number(e.target.value)] })}
          />
        </div>

        {/* Type Specific Parameters */}
        {light.type === 'spot' && (
          <div className="grp">
            <div className="gh" style={{ marginBottom: '8px' }}>
              Spot Light Shape
            </div>

            <div className="row">
              <span className="lbl">Beam Angle</span>
              <span className="val">{light.angle ?? 45}°</span>
            </div>
            <input
              type="range"
              min="10"
              max="90"
              step="1"
              value={light.angle ?? 45}
              onChange={(e) => updateLight({ angle: Number(e.target.value) })}
            />

            <div className="row" style={{ marginTop: '10px' }}>
              <span className="lbl">Edge Softness (Penumbra)</span>
              <span className="val">{((light.penumbra ?? 0.25) * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={light.penumbra ?? 0.25}
              onChange={(e) => updateLight({ penumbra: Number(e.target.value) })}
            />

            <div className="row" style={{ marginTop: '10px' }}>
              <span className="lbl">Distance Range</span>
              <span className="val">{light.distance ?? 15}m</span>
            </div>
            <input
              type="range"
              min="1"
              max="40"
              step="0.5"
              value={light.distance ?? 15}
              onChange={(e) => updateLight({ distance: Number(e.target.value) })}
            />
          </div>
        )}

        {light.type === 'point' && (
          <div className="grp">
            <div className="gh" style={{ marginBottom: '8px' }}>
              Point Falloff
            </div>

            <div className="row">
              <span className="lbl">Range</span>
              <span className="val">{(light.distance ?? 15) === 0 ? 'Infinite' : `${light.distance ?? 15}m`}</span>
            </div>
            <input
              type="range"
              min="0"
              max="40"
              step="1"
              value={light.distance ?? 15}
              onChange={(e) => updateLight({ distance: Number(e.target.value) })}
            />

            <div className="row" style={{ marginTop: '10px' }}>
              <span className="lbl">Decay</span>
              <span className="val">{light.decay ?? 2}</span>
            </div>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={light.decay ?? 2}
              onChange={(e) => updateLight({ decay: Number(e.target.value) })}
            />
          </div>
        )}

        {light.type === 'rectangle' && (
          <div className="grp">
            <div className="gh" style={{ marginBottom: '8px' }}>
              Area Light Dimensions
            </div>

            <div className="row">
              <span className="lbl">Width</span>
              <span className="val">{(light.width ?? 1.5).toFixed(2)}m</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="6"
              step="0.1"
              value={light.width ?? 1.5}
              onChange={(e) => updateLight({ width: Number(e.target.value) })}
            />

            <div className="row" style={{ marginTop: '10px' }}>
              <span className="lbl">Height</span>
              <span className="val">{(light.height ?? 1.0).toFixed(2)}m</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="6"
              step="0.1"
              value={light.height ?? 1.0}
              onChange={(e) => updateLight({ height: Number(e.target.value) })}
            />
          </div>
        )}

        {/* Delete Light Action */}
        <div style={{ marginTop: '16px', padding: '0 4px' }}>
          <button
            type="button"
            className="btn btn-sec"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              color: '#B23B2E',
              borderColor: 'rgba(178, 59, 46, 0.3)',
              fontSize: '11px',
              padding: '6px 12px',
            }}
            onClick={() => {
              if (onDeleteLight) {
                onDeleteLight(light.id);
              } else {
                onUpdateConfig((c) => ({
                  ...c,
                  lights: c.lights.filter((l) => l.id !== light.id),
                }));
              }
            }}
          >
            <TrashIcon size={12} />
            <span>Remove {light.name}</span>
          </button>
        </div>
      </div>

      {/* Color Picker Flyout */}
      <Flyout
        isOpen={colorFlyoutOpen}
        anchorEl={colorBtnRef.current}
        className="flyout-env"
        onClose={() => setColorFlyoutOpen(false)}
      >
        <div className="fy-b">
          <div className="gh" style={{ marginBottom: '8px' }}>
            Light Color
          </div>
          <ColorPickerPanel
            value={light.color || '#FFFFFF'}
            onChange={(hex) => updateLight({ color: hex })}
          />
        </div>
      </Flyout>
    </div>
  );
};
