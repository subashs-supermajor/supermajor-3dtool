import React, { useRef } from 'react';
import { SceneConfig } from '../../../types';
import { PinIcon, PlusIcon, TrashIcon, ImageIcon, TypeIcon, LinkIcon, UploadIcon } from '../../icons';

interface HotspotInspectorProps {
  hotspotId: string;
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  onDeleteHotspot: (hotspotId: string) => void;
  onStartPlaceHotspot?: () => void;
}

const FONT_FAMILIES = [
  { label: 'Inter (Default)', value: "'Inter', sans-serif" },
  { label: 'Roboto', value: "'Roboto', sans-serif" },
  { label: 'Outfit', value: "'Outfit', sans-serif" },
  { label: 'Playfair Display (Serif)', value: "'Playfair Display', serif" },
  { label: 'Space Mono (Monospace)', value: "'Space Mono', monospace" },
  { label: 'Cinzel (Editorial)', value: "'Cinzel', serif" },
  { label: 'Poppins', value: "'Poppins', sans-serif" },
  { label: 'Montserrat', value: "'Montserrat', sans-serif" },
];

export const HotspotInspector: React.FC<HotspotInspectorProps> = ({
  hotspotId,
  config,
  onUpdateConfig,
  onDeleteHotspot,
  onStartPlaceHotspot,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const index = config.hotspots.findIndex((x) => x.id === hotspotId);
  const h = config.hotspots[index];

  if (!h) return null;

  const updateH = (fields: Partial<typeof h>) => {
    onUpdateConfig((c) => ({
      ...c,
      hotspots: c.hotspots.map((item) =>
        item.id === h.id ? { ...item, ...fields } : item
      ),
    }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (loadEv) => {
      const dataUrl = loadEv.target?.result as string;
      if (dataUrl) {
        updateH({ imageUrl: dataUrl, imageSize: h.imageSize || 'md' });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div style={{ paddingBottom: '24px' }}>
      <div className="rp-h">
        <div className="ic">
          <PinIcon size={14} />
        </div>
        <div>
          <h3>Hotspot {index + 1}</h3>
          <div className="t">Card &amp; Annotation Customizer</div>
        </div>
      </div>

      <div className="rp-b">
        {/* Section 1: Title & Typography */}
        <div className="grp">
          <div className="field" style={{ marginBottom: '8px' }}>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Title / Label
            </label>
            <input
              type="text"
              placeholder="e.g. Ergonomic Leather Cushion"
              value={h.label || ''}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 'var(--r-sm)',
                border: '1px solid var(--line)',
                background: 'var(--card-bg, #fff)',
                fontSize: '12px',
                outline: 'none',
              }}
              onChange={(e) => updateH({ label: e.target.value })}
            />
          </div>

          <div className="field" style={{ marginBottom: '8px' }}>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Font Family
            </label>
            <select
              style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: 'var(--r-sm)', border: '1px solid var(--line)', background: 'var(--card-bg, #fff)' }}
              value={h.fontFamily || "'Inter', sans-serif"}
              onChange={(e) => updateH({ fontFamily: e.target.value })}
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="row" style={{ alignItems: 'center', marginBottom: '8px' }}>
            <span className="lbl" style={{ fontSize: '11px' }}>Title Size (px)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input
                type="number"
                min={8}
                max={36}
                value={h.titleFontSize || 12}
                onChange={(e) => updateH({ titleFontSize: Number(e.target.value) || 12 })}
                style={{
                  width: '64px',
                  padding: '4px 6px',
                  fontSize: '11.5px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  outline: 'none',
                  textAlign: 'center',
                }}
              />
              <span style={{ fontSize: '11px', color: '#888' }}>px</span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: '8px' }}>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Feature Description / Info
            </label>
            <textarea
              placeholder="Describe feature details, materials, dimensions..."
              value={h.description || ''}
              rows={3}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 'var(--r-sm)',
                border: '1px solid var(--line)',
                background: 'var(--card-bg, #fff)',
                fontSize: `${h.fontSize || 11}px`,
                lineHeight: '1.4',
                resize: 'vertical',
                outline: 'none',
                fontFamily: h.fontFamily || 'inherit',
              }}
              onChange={(e) => updateH({ description: e.target.value })}
            />
          </div>

          <div className="row" style={{ alignItems: 'center' }}>
            <span className="lbl" style={{ fontSize: '11px' }}>Body Text Size (px)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input
                type="number"
                min={8}
                max={30}
                value={h.fontSize || 11}
                onChange={(e) => updateH({ fontSize: Number(e.target.value) || 11 })}
                style={{
                  width: '64px',
                  padding: '4px 6px',
                  fontSize: '11.5px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  outline: 'none',
                  textAlign: 'center',
                }}
              />
              <span style={{ fontSize: '11px', color: '#888' }}>px</span>
            </div>
          </div>
        </div>

        {/* Section 2: Hotspot Image */}
        <div className="grp" style={{ marginTop: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ImageIcon size={13} style={{ color: 'var(--blue, #2c55e8)' }} />
              <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink)' }}>
                Hotspot Image
              </span>
            </div>
            {h.imageUrl && (
              <button
                className="btn btn-gh"
                style={{ height: '20px', padding: '0 6px', fontSize: '10px', color: 'var(--red)' }}
                onClick={() => updateH({ imageUrl: undefined })}
                title="Delete image"
              >
                <TrashIcon size={10} />
              </button>
            )}
          </div>

          {h.imageUrl ? (
            <div>
              <div style={{ position: 'relative', width: '100%', height: h.imageSize === 'sm' ? '70px' : h.imageSize === 'lg' ? '140px' : '100px', borderRadius: 'var(--r-sm)', overflow: 'hidden', border: '1px solid var(--line)', marginBottom: '8px', background: '#f5f5f5' }}>
                <img src={h.imageUrl} alt="Hotspot preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>

              {/* Image Size Selector */}
              <div className="row" style={{ alignItems: 'center', marginBottom: '6px' }}>
                <span className="lbl" style={{ fontSize: '11px' }}>Image Size</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      className={`btn ${h.imageSize === sz || (!h.imageSize && sz === 'md') ? 'btn-pri' : 'btn-sec'}`}
                      style={{ height: '22px', padding: '0 8px', fontSize: '10.5px' }}
                      onClick={() => updateH({ imageSize: sz })}
                    >
                      {sz === 'sm' ? 'Small' : sz === 'md' ? 'Medium' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleImageUpload}
              />
              <button
                className="btn btn-sec"
                style={{ width: '100%', height: '30px', fontSize: '11px', gap: '6px', marginBottom: '6px' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadIcon size={12} />
                Upload Image File
              </button>
              {/* <input
                type="text"
                placeholder="Or paste image URL (https://...)"
                style={{
                  width: '100%',
                  padding: '5px 8px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  fontSize: '11px',
                  outline: 'none',
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = (e.target as HTMLInputElement).value.trim();
                    if (val) updateH({ imageUrl: val, imageSize: 'md' });
                  }
                }}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val) updateH({ imageUrl: val, imageSize: 'md' });
                }}
              /> */}
            </div>
          )}
        </div>

        {/* Section 3: Interactive Action Button & Animation Trigger */}
        <div className="grp" style={{ marginTop: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <LinkIcon size={13} style={{ color: 'var(--green, #3e8b45)' }} />
              <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink)' }}>
                Action Button &amp; Triggers
              </span>
            </div>
            {h.buttonText && (
              <button
                className="btn btn-gh"
                style={{ height: '20px', padding: '0 6px', fontSize: '10px', color: 'var(--red)' }}
                onClick={() => updateH({ buttonText: undefined, buttonUrl: undefined })}
                title="Delete button"
              >
                <TrashIcon size={10} />
              </button>
            )}
          </div>

          {h.buttonText !== undefined ? (
            <div>
              <div className="field" style={{ marginBottom: '6px' }}>
                <label style={{ fontSize: '10.5px', fontWeight: 600, display: 'block', marginBottom: '3px' }}>
                  Button Label
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shop Now / Learn More"
                  value={h.buttonText}
                  style={{
                    width: '100%',
                    padding: '5px 8px',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--line)',
                    background: 'var(--card-bg, #fff)',
                    fontSize: '11.5px',
                    outline: 'none',
                  }}
                  onChange={(e) => updateH({ buttonText: e.target.value })}
                />
              </div>

              <div className="field" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '10.5px', fontWeight: 600, display: 'block', marginBottom: '3px' }}>
                  Target Link / URL
                </label>
                <input
                  type="text"
                  placeholder="https://yourstore.com/product"
                  value={h.buttonUrl || ''}
                  style={{
                    width: '100%',
                    padding: '5px 8px',
                    borderRadius: 'var(--r-sm)',
                    border: '1px solid var(--line)',
                    background: 'var(--card-bg, #fff)',
                    fontSize: '11px',
                    outline: 'none',
                  }}
                  onChange={(e) => updateH({ buttonUrl: e.target.value })}
                />
              </div>

              {/* Button Size Selector */}
              <div className="row" style={{ alignItems: 'center', marginBottom: '8px' }}>
                <span className="lbl" style={{ fontSize: '11px' }}>Button Size</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      className={`btn ${h.buttonSize === sz || (!h.buttonSize && sz === 'md') ? 'btn-pri' : 'btn-sec'}`}
                      style={{ height: '22px', padding: '0 8px', fontSize: '10.5px' }}
                      onClick={() => updateH({ buttonSize: sz })}
                    >
                      {sz === 'sm' ? 'Small' : sz === 'md' ? 'Medium' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <button
              className="btn btn-sec"
              style={{ width: '100%', height: '28px', fontSize: '11px', gap: '6px', marginBottom: '8px' }}
              onClick={() => updateH({ buttonText: 'Explore Details', buttonUrl: '#', buttonSize: 'md' })}
            >
              <PlusIcon size={12} />
              Add Button
            </button>
          )}
        </div>

        {/* Section 4: Card Width & Placement */}
        <div className="grp" style={{ marginTop: '10px' }}>
          <div className="row" style={{ alignItems: 'center', marginBottom: '8px' }}>
            <span className="lbl" style={{ fontSize: '11px' }}>Card Width (px)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input
                type="number"
                min={140}
                max={500}
                step={5}
                value={h.cardWidth || 230}
                onChange={(e) => updateH({ cardWidth: Number(e.target.value) || 230 })}
                style={{
                  width: '64px',
                  padding: '4px 6px',
                  fontSize: '11.5px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  outline: 'none',
                  textAlign: 'center',
                }}
              />
              <span style={{ fontSize: '11px', color: '#888' }}>px</span>
            </div>
          </div>

          <div style={{ padding: '6px 0 2px', borderTop: '1px solid var(--line)' }}>
            <div className="lbl" style={{ fontSize: '10.5px', marginBottom: '5px' }}>
              3D Surface Position (model space)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              {(() => {
                const nums = (h.position || '')
                  .trim()
                  .split(/\s+/)
                  .map((v) => parseFloat(v));
                return (['X', 'Y', 'Z'] as const).map((axis, i) => (
                  <div
                    key={axis}
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--r-sm)',
                      padding: '4px 6px',
                      background: 'var(--card-bg, #fff)',
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 700, color: '#888' }}>{axis}</div>
                    <div style={{ fontSize: '10.5px', fontFamily: 'Space Mono, monospace' }}>
                      {Number.isFinite(nums[i]) ? nums[i].toFixed(4) : '0.0000'}
                    </div>
                  </div>
                ));
              })()}
            </div>
            <div style={{ fontSize: '9.5px', color: '#999', marginTop: '5px' }}>
              Click anywhere on the model to move this hotspot here.
            </div>
          </div>

          {onStartPlaceHotspot && (
            <button
              className="btn btn-sec"
              style={{ width: '100%', marginTop: '12px', height: '28px', fontSize: '11px', gap: '6px' }}
              onClick={onStartPlaceHotspot}
            >
              <PlusIcon size={12} />
              Add Another Hotspot
            </button>
          )}

          <button
            className="btn btn-gh"
            style={{ width: '100%', marginTop: '8px', height: '28px', fontSize: '11px', color: 'var(--red)', gap: '6px' }}
            onClick={() => onDeleteHotspot(h.id)}
          >
            <TrashIcon size={12} />
            Delete Entire Hotspot
          </button>
        </div>
      </div>
    </div>
  );
};
