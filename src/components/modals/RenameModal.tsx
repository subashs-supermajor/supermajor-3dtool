import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';

interface RenameModalProps {
  isOpen: boolean;
  title?: string;
  initialValue: string;
  onClose: () => void;
  onSave: (newName: string) => void;
}

export const RenameModal: React.FC<RenameModalProps> = ({
  isOpen,
  title = 'Rename',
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
      onSave(value.trim());
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="mhead">
          <h3>{title}</h3>
        </div>
        <div className="mbody">
          <div className="field">
            <label>Name</label>
            <input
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
          <button type="submit" className="btn btn-pri">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
};
