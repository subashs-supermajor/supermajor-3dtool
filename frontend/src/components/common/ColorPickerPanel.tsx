import React, { useEffect, useRef, useState } from 'react';
import { HSV, hexToHsv, hsvToHex } from '../../utils/color';

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

interface ColorPickerPanelProps {
  /** Current color as a hex string, e.g. "#FF0000". */
  value: string;
  onChange: (hex: string) => void;
}

/**
 * A self-contained saturation/value + hue color picker (no external library —
 * none is used elsewhere in this project). Layout is a saturation/value
 * square, a horizontal hue slider beneath it, and a live preview + editable
 * hex field.
 */
export const ColorPickerPanel: React.FC<ColorPickerPanelProps> = ({ value, onChange }) => {
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value || '#FFFFFF'));
  const [hexInput, setHexInput] = useState((value || '#FFFFFF').toUpperCase());
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  // Re-sync from outside changes (e.g. a solid/gradient swatch was clicked elsewhere).
  useEffect(() => {
    if (!value) return;
    setHsv(hexToHsv(value));
    setHexInput(value.toUpperCase());
  }, [value]);

  const commit = (next: HSV) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexInput(hex);
    onChange(hex);
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = svRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const currentHue = hsv.h;

    const update = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const x = clamp(clientX - rect.left, 0, rect.width);
      const y = clamp(clientY - rect.top, 0, rect.height);
      commit({ h: currentHue, s: (x / rect.width) * 100, v: 100 - (y / rect.height) * 100 });
    };

    update(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => update(ev.clientX, ev.clientY);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hueRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const currentSat = hsv.s;
    const currentVal = hsv.v;

    const update = (clientX: number) => {
      const rect = el.getBoundingClientRect();
      const x = clamp(clientX - rect.left, 0, rect.width);
      commit({ h: (x / rect.width) * 360, s: currentSat, v: currentVal });
    };

    update(e.clientX);
    const onMove = (ev: PointerEvent) => update(ev.clientX);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  const commitHexInput = () => {
    let v = hexInput.trim();
    if (!v.startsWith('#')) v = `#${v}`;
    if (/^#[0-9a-fA-F]{6}$/.test(v) || /^#[0-9a-fA-F]{3}$/.test(v)) {
      commit(hexToHsv(v));
    } else {
      // Invalid input — revert the field to the last valid color.
      setHexInput(hsvToHex(hsv));
    }
  };

  const currentHex = hsvToHex(hsv);

  return (
    <div className="cp-panel">
      <div
        ref={svRef}
        className="cp-sv"
        style={{ background: `hsl(${hsv.h}, 100%, 50%)` }}
        onPointerDown={handleSvPointerDown}
      >
        <div className="cp-sv-white" />
        <div className="cp-sv-black" />
        <div className="cp-sv-handle" style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%` }} />
      </div>

      <div ref={hueRef} className="cp-hue" onPointerDown={handleHuePointerDown}>
        <div className="cp-hue-handle" style={{ left: `${(hsv.h / 360) * 100}%` }} />
      </div>

      <div className="cp-preview-row">
        <span className="cp-preview" style={{ background: currentHex }} />
        <input
          className="cp-hex-input"
          value={hexInput}
          onChange={(e) => setHexInput(e.target.value)}
          onBlur={commitHexInput}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitHexInput();
              (e.target as HTMLInputElement).blur();
            }
          }}
          spellCheck={false}
          maxLength={7}
        />
      </div>
    </div>
  );
};
