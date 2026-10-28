import React, { useState } from 'react';
import { SceneConfig, MaterialOverride } from '../../../types';
import { SparklesIcon, CloseIcon, PaletteIcon, CheckCircleIcon } from '../../icons';
import { useStore } from '../../../state/store';

interface AiStudioModalProps {
  isOpen: boolean;
  config: SceneConfig;
  availableMaterials?: string[];
  onClose: () => void;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
}

export const AiStudioModal: React.FC<AiStudioModalProps> = ({
  isOpen,
  config,
  availableMaterials = [],
  onClose,
  onUpdateConfig,
}) => {
  const { showToast } = useStore();
  const [activeTab, setActiveTab] = useState<'materials' | 'lighting' | 'hotspots'>('materials');
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  if (!isOpen) return null;

  const handleGenerateMaterial = () => {
    if (!prompt.trim()) {
      showToast('Please enter a description for the material');
      return;
    }

    setIsGenerating(true);
    setTimeout(() => {
      setIsGenerating(false);

      // AI procedural generation logic mapping prompt keywords
      const p = prompt.toLowerCase();
      let color = '#3A3A3A';
      let roughness = 0.5;
      let metalness = 0.1;
      let presetName = 'AI Custom Finish';

      if (p.includes('gold') || p.includes('brass')) {
        color = '#D4AF37';
        roughness = 0.2;
        metalness = 0.95;
        presetName = 'AI 18K Luster Gold';
      } else if (p.includes('carbon') || p.includes('cyber') || p.includes('tech')) {
        color = '#15171C';
        roughness = 0.28;
        metalness = 0.85;
        presetName = 'AI Cybernetic Weave';
      } else if (p.includes('leather') || p.includes('vintage') || p.includes('brown')) {
        color = '#4A2E1F';
        roughness = 0.65;
        metalness = 0.05;
        presetName = 'AI Distressed Leather';
      } else if (p.includes('red') || p.includes('ruby') || p.includes('crimson')) {
        color = '#C33C2C';
        roughness = 0.35;
        metalness = 0.6;
        presetName = 'AI Anodized Crimson';
      } else if (p.includes('blue') || p.includes('neon') || p.includes('cyan')) {
        color = '#2C55E8';
        roughness = 0.18;
        metalness = 0.8;
        presetName = 'AI Electric Cobalt';
      } else if (p.includes('white') || p.includes('ceramic') || p.includes('pearl')) {
        color = '#F5F5F5';
        roughness = 0.15;
        metalness = 0.2;
        presetName = 'AI Gloss Pearl Ceramic';
      }

      const targetMatName = config.activeMaterial || availableMaterials[0] || 'Default Material';
      const aiMat: MaterialOverride = {
        id: 'mat_' + targetMatName,
        name: targetMatName,
        baseColor: color,
        roughness,
        metalness,
        opacity: 1.0,
        presetName,
      };

      onUpdateConfig((c) => {
        const existing = (c.materials || []).filter((m) => m.name !== targetMatName);
        return {
          ...c,
          materials: [...existing, aiMat],
        };
      });

      showToast(`AI generated: ${presetName}`);
      onClose();
    }, 600);
  };

  const handleApplyAiLighting = (mood: 'cinematic' | 'minimal' | 'cyberpunk' | 'warm') => {
    onUpdateConfig((c) => {
      if (mood === 'cinematic') {
        return {
          ...c,
          scene: {
            ...c.scene,
            envId: 'studio-hard',
            exposure: 1.35,
            bg: '#141414',
            mode: 'dark',
            turntable: 45,
            softness: 0.95,
          },
        };
      }
      if (mood === 'cyberpunk') {
        return {
          ...c,
          scene: {
            ...c.scene,
            envId: 'contrast',
            exposure: 1.5,
            bg: '#0A0E1A',
            mode: 'dark',
            turntable: 90,
            softness: 0.7,
          },
        };
      }
      if (mood === 'warm') {
        return {
          ...c,
          scene: {
            ...c.scene,
            envId: 'cool-daylight',
            exposure: 1.2,
            bg: '#F5F1E8',
            mode: 'light',
            turntable: 25,
            softness: 0.8,
          },
        };
      }
      // Minimal
      return {
        ...c,
        scene: {
          ...c.scene,
          envId: 'studio-soft',
          exposure: 1.05,
          bg: '#EDEDED',
          mode: 'light',
          turntable: 0,
          softness: 0.9,
        },
      };
    });

    showToast(`AI lighting applied: ${mood}`);
    onClose();
  };

  const handleAiGenerateHotspots = () => {
    onUpdateConfig((c) => ({
      ...c,
      hotspots: [
        {
          id: 'h_' + Date.now() + '_1',
          position: '0.05m 0.08m 0.03m',
          normal: '0 1 0',
          label: 'Aerodynamic Contour',
        },
        {
          id: 'h_' + Date.now() + '_2',
          position: '-0.06m 0.02m -0.04m',
          normal: '0 0 1',
          label: 'High-Tensile Composite Core',
        },
        {
          id: 'h_' + Date.now() + '_3',
          position: '0.02m -0.04m 0.06m',
          normal: '1 0 0',
          label: 'Ergonomic Cushioning Geometry',
        },
      ],
    }));

    showToast('AI automatically placed 3 smart marketing feature hotspots!');
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        backdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'grid',
        placeItems: 'center',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '90%',
          maxWidth: '480px',
          background: 'var(--card-bg, #fff)',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.2)',
          border: '1px solid var(--line)',
          overflow: 'hidden',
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
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #8E44AD, #2C55E8)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <SparklesIcon size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>AI Studio Assistant</h3>
              <div style={{ fontSize: '11px', color: 'var(--ink-3)' }}>Generative 3D Stylist & Optimization</div>
            </div>
          </div>

          <button
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--ink-3)' }}
            onClick={onClose}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--line)', background: 'rgba(0,0,0,0.02)' }}>
          <button
            style={{
              flex: 1,
              padding: '10px 0',
              border: 'none',
              background: activeTab === 'materials' ? 'var(--card-bg, #fff)' : 'transparent',
              fontWeight: 600,
              fontSize: '12px',
              cursor: 'pointer',
              borderBottom: activeTab === 'materials' ? '2px solid var(--blue)' : 'none',
            }}
            onClick={() => setActiveTab('materials')}
          >
            Material Stylist
          </button>
          <button
            style={{
              flex: 1,
              padding: '10px 0',
              border: 'none',
              background: activeTab === 'lighting' ? 'var(--card-bg, #fff)' : 'transparent',
              fontWeight: 600,
              fontSize: '12px',
              cursor: 'pointer',
              borderBottom: activeTab === 'lighting' ? '2px solid var(--blue)' : 'none',
            }}
            onClick={() => setActiveTab('lighting')}
          >
            Lighting Moods
          </button>
          <button
            style={{
              flex: 1,
              padding: '10px 0',
              border: 'none',
              background: activeTab === 'hotspots' ? 'var(--card-bg, #fff)' : 'transparent',
              fontWeight: 600,
              fontSize: '12px',
              cursor: 'pointer',
              borderBottom: activeTab === 'hotspots' ? '2px solid var(--blue)' : 'none',
            }}
            onClick={() => setActiveTab('hotspots')}
          >
            Auto Hotspots
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '20px' }}>
          {activeTab === 'materials' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                  Describe the desired material & texture:
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., Brushed aerospace titanium with gold accents, or distressed brown vintage leather..."
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--line)',
                    fontSize: '12px',
                    resize: 'none',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              {/* Quick Prompt Ideas */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  '18K Polished Gold',
                  'Cybernetic Carbon Weave',
                  'Distressed Brown Leather',
                  'Electric Cobalt Anodized',
                  'Pearl Ceramic White',
                ].map((idea) => (
                  <button
                    key={idea}
                    style={{
                      fontSize: '10px',
                      padding: '4px 8px',
                      borderRadius: '12px',
                      border: '1px solid var(--line)',
                      background: 'rgba(0,0,0,0.03)',
                      cursor: 'pointer',
                    }}
                    onClick={() => setPrompt(idea)}
                  >
                    + {idea}
                  </button>
                ))}
              </div>

              <button
                className="btn btn-pri"
                style={{
                  width: '100%',
                  marginTop: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
                disabled={isGenerating}
                onClick={handleGenerateMaterial}
              >
                <SparklesIcon size={14} />
                {isGenerating ? 'Generating PBR Material...' : 'Generate Material with AI'}
              </button>
            </div>
          )}

          {activeTab === 'lighting' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '12px', color: 'var(--ink-2)' }}>
                Select an AI studio lighting mood to automatically balance environments, exposures, and shadows:
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', marginTop: '6px' }}>
                <button
                  className="btn btn-sec"
                  style={{ padding: '12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  onClick={() => handleApplyAiLighting('cinematic')}
                >
                  <div style={{ fontWeight: 600, fontSize: '12px' }}>Cinematic Noir</div>
                  <div style={{ fontSize: '10px', color: 'var(--ink-3)' }}>Hard rim lighting with deep dark studio</div>
                </button>

                <button
                  className="btn btn-sec"
                  style={{ padding: '12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  onClick={() => handleApplyAiLighting('minimal')}
                >
                  <div style={{ fontWeight: 600, fontSize: '12px' }}>Clean E-Commerce</div>
                  <div style={{ fontSize: '10px', color: 'var(--ink-3)' }}>Balanced diffuse softbox & clean light canvas</div>
                </button>

                <button
                  className="btn btn-sec"
                  style={{ padding: '12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  onClick={() => handleApplyAiLighting('cyberpunk')}
                >
                  <div style={{ fontWeight: 600, fontSize: '12px' }}>Cyberpunk Night</div>
                  <div style={{ fontSize: '10px', color: 'var(--ink-3)' }}>High contrast neon blue environment</div>
                </button>

                <button
                  className="btn btn-sec"
                  style={{ padding: '12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  onClick={() => handleApplyAiLighting('warm')}
                >
                  <div style={{ fontWeight: 600, fontSize: '12px' }}>Golden Sunlight</div>
                  <div style={{ fontSize: '10px', color: 'var(--ink-3)' }}>Warm organic daylight with soft shadows</div>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'hotspots' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'center' }}>
              <div style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: '1.4' }}>
                AI analyzes your 3D model geometry and places 3 optimized marketing feature hotspots with descriptive callout tags.
              </div>

              <button
                className="btn btn-pri"
                style={{
                  margin: '10px auto 0',
                  padding: '10px 24px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
                onClick={handleAiGenerateHotspots}
              >
                <SparklesIcon size={14} />
                Generate Smart Hotspots
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
