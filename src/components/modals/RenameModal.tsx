import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';

interface RenameModalProps {
  isOpen: boolean;
  title?: string;
  /** Field label; defaults to "Name". */
  label?: string;
  /** Small line under the title, e.g. "Step 1 of 2". */
  step?: string;
  /** Submit button text; defaults to "Save". */
  submitLabel?: string;
  initialValue: string;
  onClose: () => void;
  onSave: (newName: string) => void;
}

export const RenameModal: React.FC<RenameModalProps> = ({
  isOpen,
  title = 'Rename',
  label = 'Name',
  step,
  submitLabel = 'Save',
  initialValue,
  onClose,
  onSave,
}) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim()) {
      // Close first: onSave may open a follow-up rename in this same modal.
      onClose();
      onSave(value.trim());
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="mhead">
          <h3>{title}</h3>
          {step && <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginTop: '2px' }}>{step}</div>}
        </div>
        <div className="mbody">
          <div className="field">
            <label htmlFor="rename-input">{label}</label>
            <input
              id="rename-input"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoFocus
            />
          </div>
        </div>
        <div className="mfoot">
          <button type="button" className="btn btn-sec" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-pri" disabled={!value.trim()}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};
