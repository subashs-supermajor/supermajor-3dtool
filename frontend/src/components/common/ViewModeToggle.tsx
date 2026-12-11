import React from 'react';
import { LayoutGrid, Table2, LayoutList } from 'lucide-react';

export type CollectionViewMode = 'grid' | 'table' | 'detail';

interface ViewModeToggleProps {
  value: CollectionViewMode;
  onChange: (mode: CollectionViewMode) => void;
}

const MODES: Array<{ id: CollectionViewMode; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'grid', label: 'Grid view', Icon: LayoutGrid },
  { id: 'table', label: 'Table view', Icon: Table2 },
  { id: 'detail', label: 'Detail view', Icon: LayoutList },
];

export const ViewModeToggle: React.FC<ViewModeToggleProps> = ({ value, onChange }) => {
  return (
    <div className="view-toggle" role="group" aria-label="View mode">
      {MODES.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            className={`view-toggle-btn ${active ? 'on' : ''}`}
            aria-label={label}
            aria-pressed={active}
            title={label}
            onClick={() => onChange(id)}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
};
