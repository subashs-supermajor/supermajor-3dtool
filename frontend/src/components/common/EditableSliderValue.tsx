import React, { useEffect, useRef, useState } from 'react';

interface EditableSliderValueProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  suffix?: string;
  zeroLabel?: string;
  disabled?: boolean;
  ariaLabel?: string;
  style?: React.CSSProperties;
  onChange: (nextValue: number) => void;
}

export const EditableSliderValue: React.FC<EditableSliderValueProps> = ({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  suffix = '',
  zeroLabel,
  disabled = false,
  ariaLabel,
  style,
  onChange,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  const safeValue = Number.isFinite(value) ? value : min;
  const formattedDisplay =
    zeroLabel && safeValue === 0 ? zeroLabel : `${safeValue.toFixed(decimals)}${suffix}`;

  useEffect(() => {
    if (!isEditing) {
      setDraft(formattedDisplay);
    }
  }, [formattedDisplay, isEditing]);

  const clampAndRound = (n: number) => {
    const clamped = Math.min(max, Math.max(min, n));
    const factor = Math.pow(10, decimals);
    return Math.round(clamped * factor) / factor;
  };

  const commitDraft = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      const next = clampAndRound(parsed);
      if (next !== safeValue) {
        onChange(next);
      }
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (disabled) return;
    cancelledRef.current = false;
    setIsEditing(true);
    const cleanNum = Number(safeValue.toFixed(decimals)).toString();
    setDraft(cleanNum);
    requestAnimationFrame(() => {
      e.target.select();
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '-' || trimmed.endsWith('.')) return;
    const parsed = parseFloat(trimmed);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (!cancelledRef.current) {
      commitDraft(draft);
    }
    cancelledRef.current = false;
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft(draft);
      setIsEditing(false);
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelledRef.current = true;
      setIsEditing(false);
      setDraft(formattedDisplay);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = e.key === 'ArrowUp' ? step : -step;
      const base = parseFloat(draft);
      const current = Number.isFinite(base) ? base : safeValue;
      const next = clampAndRound(current + delta);
      setDraft(Number(next.toFixed(decimals)).toString());
      onChange(next);
    }
  };

  const chWidth = Math.max(4, (isEditing ? draft.length : formattedDisplay.length) + 1);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      className="val val-input"
      aria-label={ariaLabel}
      disabled={disabled}
      value={isEditing ? draft : formattedDisplay}
      style={{ width: `${chWidth}ch`, ...style }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
};
