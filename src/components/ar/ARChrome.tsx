/**
 * Presentational building blocks shared by every AR screen (furniture WebXR,
 * furniture demo, appliance WebXR, appliance manual). No AR logic lives here.
 */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const ICON = { size: 20, strokeWidth: 1.75 } as const;

interface CloseButtonProps {
  onClick?: () => void;
  label?: string;
  /** Light button for the product preview; glass for the camera screens. */
  tone?: 'light' | 'glass';
  className?: string;
  /** model-viewer slot (e.g. "exit-webxr-ar-button" ends the WebXR session itself). */
  slot?: string;
}

export const CloseButton: React.FC<CloseButtonProps> = ({ onClick, label = 'Close', tone = 'glass', className = '', slot }) => (
  <button
    type="button"
    className={`arx-iconbtn ${tone === 'glass' ? 'arx-iconbtn--glass' : ''} ${className}`}
    onClick={onClick}
    aria-label={label}
    title={label}
    slot={slot}
  >
    <X {...ICON} aria-hidden="true" />
  </button>
);

interface ARTopBarProps {
  onClose?: () => void;
  /** e.g. "Demo" — omitted for real products measured live. */
  badge?: string | null;
  /** Hide the close button when model-viewer's exit slot renders it instead. */
  hideClose?: boolean;
}

export const ARTopBar: React.FC<ARTopBarProps> = ({ onClose, badge, hideClose }) => (
  <div className="arx-topbar">
    {!hideClose && <CloseButton onClick={onClose} label="Close AR" />}
    {badge && <span className="arx-badge">{badge}</span>}
  </div>
);

interface ARInstructionOverlayProps {
  title: string;
  sub?: string;
  align?: 'center' | 'left';
}

/** The translucent instruction card above the controls. Announced to screen readers. */
export const ARInstructionOverlay: React.FC<ARInstructionOverlayProps> = ({ title, sub, align = 'center' }) => (
  <div className={`arx-instruction ${align === 'left' ? 'arx-instruction--left' : ''}`} role="status" aria-live="polite">
    <p className="arx-instruction__title">{title}</p>
    {sub && <p className="arx-instruction__sub">{sub}</p>}
  </div>
);

interface ARStatusPillProps {
  icon?: LucideIcon;
  /** Animated "…" for in-progress states like "Finding the floor". */
  busy?: boolean;
  tone?: 'glass' | 'light' | 'ok' | 'bad';
  wide?: boolean;
  children: React.ReactNode;
}

export const ARStatusPill: React.FC<ARStatusPillProps> = ({ icon: Icon, busy, tone = 'glass', wide, children }) => (
  <div className={`arx-pill ${tone !== 'glass' ? `arx-pill--${tone}` : ''} ${wide ? 'arx-pill--wide' : ''}`} role="status" aria-live="polite">
    {busy && (
      <span className="arx-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    )}
    {Icon && <Icon size={16} strokeWidth={1.9} aria-hidden="true" />}
    <span>{children}</span>
  </div>
);

export interface ARControlAction {
  icon: LucideIcon;
  label: string;
  /** Longer accessible name, e.g. "Show true size measurements". */
  ariaLabel?: string;
  onClick: () => void;
  /** Toggle buttons expose aria-pressed. */
  pressed?: boolean;
  disabled?: boolean;
}

interface ARPlacementControlsProps {
  left: ARControlAction;
  right: ARControlAction;
  /** Central circular control: shows the current finish; tapping cycles finishes. */
  centre: { colour: string; ariaLabel: string; onClick: () => void; disabled?: boolean };
}

const ControlButton: React.FC<{ action: ARControlAction }> = ({ action }) => {
  const Icon = action.icon;
  return (
    <button
      type="button"
      className="arx-ctl"
      onClick={action.onClick}
      aria-label={action.ariaLabel || action.label}
      title={action.ariaLabel || action.label}
      aria-pressed={action.pressed === undefined ? undefined : action.pressed}
      disabled={action.disabled}
    >
      <span className="arx-ctl__ic">
        <Icon {...ICON} aria-hidden="true" />
      </span>
      <span aria-hidden="true">{action.label}</span>
    </button>
  );
};

export const ARPlacementControls: React.FC<ARPlacementControlsProps> = ({ left, right, centre }) => (
  <div className="arx-controls">
    <ControlButton action={left} />
    <button
      type="button"
      className="arx-shutter"
      onClick={centre.onClick}
      aria-label={centre.ariaLabel}
      title={centre.ariaLabel}
      disabled={centre.disabled}
    >
      <span className="arx-shutter__fill" style={{ background: centre.colour }} />
    </button>
    <ControlButton action={right} />
  </div>
);

export const ARPoweredBy: React.FC<{ tone?: 'dark' | 'light' }> = ({ tone = 'dark' }) =>
  tone === 'dark' ? <span className="arx-powered">Powered by Super Major</span> : <p className="arx-footer">Powered by Super Major</p>;

/** Self-dismissing confirmation, e.g. after "Add". `id` changes re-trigger it. */
export const ARToast: React.FC<{ message: string | null; id: number; icon?: LucideIcon }> = ({ message, id, icon: Icon }) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 2600);
    return () => window.clearTimeout(t);
  }, [message, id]);
  if (!visible || !message) return null;
  return (
    <div className="arx-toast" role="status" aria-live="polite">
      {Icon && <Icon size={16} strokeWidth={2} aria-hidden="true" />}
      {message}
    </div>
  );
};
