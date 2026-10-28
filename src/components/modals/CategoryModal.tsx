import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';

interface CategoryModalProps {
  isOpen: boolean;
  currentCategory?: string;
  categories: string[];
  onClose: () => void;
  onSave: (category: string) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  currentCategory = '',
  categories,
  onClose,
  onSave,
}) => {
  const [selectedCat, setSelectedCat] = useState(currentCategory);
  const [customCat, setCustomCat] = useState('');

  useEffect(() => {
    if (currentCategory && !categories.includes(currentCategory)) {
      setSelectedCat('Custom…');
      setCustomCat(currentCategory);
    } else {
      setSelectedCat(currentCategory || '');
      setCustomCat('');
    }
  }, [currentCategory, categories, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCat = selectedCat === 'Custom…' ? customCat.trim() : selectedCat;
    if (finalCat) {
      onSave(finalCat);
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="mhead">
          <h3>Select Category</h3>
        </div>
        <div className="mbody">
          <div className="field">
            <label>Category</label>
            <select
              style={{ width: '100%' }}
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              autoFocus
            >
              <option value="">Choose category…</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="Custom…">Custom…</option>
            </select>
          </div>
          {selectedCat === 'Custom…' && (
            <div className="field" style={{ marginTop: '10px' }}>
              <label>Custom category name</label>
              <input
                type="text"
                placeholder="Enter category name"
                value={customCat}
                onChange={(e) => setCustomCat(e.target.value)}
                autoFocus
              />
            </div>
          )}
        </div>
        <div className="mfoot">
          <button type="button" className="btn btn-sec" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-pri"
            disabled={!selectedCat || (selectedCat === 'Custom…' && !customCat.trim())}
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
};
