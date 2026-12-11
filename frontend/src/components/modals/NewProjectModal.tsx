import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { useStore } from '../../state/store';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newProjectId: string, newModelId?: string) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({ isOpen, onClose, onCreated }) => {
  const { budgets, addBudget, createProject } = useStore();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Eyewear');
  const [customCatName, setCustomCatName] = useState('');
  const [customBudget, setCustomBudget] = useState('60000');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalCat = category;
    if (category === 'Custom…') {
      finalCat = customCatName.trim() || 'Custom';
      const b = parseInt(customBudget.replace(/\D/g, ''), 10) || 60000;
      addBudget(finalCat, b);
    } else if (category === 'Choose Category' || category === 'Choose category') {
      finalCat = 'Eyewear';
    }
    const result = createProject(name, desc, finalCat);
    const pid = result.projectId;
    const mid = result.modelId;
    setName('');
    setDesc('');
    setCategory('Eyewear');
    onClose();
    onCreated(pid, mid);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="mhead">
          <h3>New project</h3>
          <p>A project holds the models for one collection or brief.</p>
        </div>
        <div className="mbody">
          <div className="field">
            <label>Name</label>
            <input
              type="text"
              placeholder="Enter Product Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label>Description</label>
            <input
              type="text"
              placeholder="What's in this project"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Category</label>
            <select
              style={{ width: '100%' }}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {Object.keys(budgets).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="Custom…">Custom…</option>
            </select>
          </div>

          {category === 'Custom…' && (
            <div style={{ marginTop: '10px' }}>
              <div className="field">
                <label>Category name</label>
                <input
                  type="text"
                  placeholder="Enter Your Category Name"
                  value={customCatName}
                  onChange={(e) => setCustomCatName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Triangle budget</label>
                <input
                  type="text"
                  className="mono"
                  value={customBudget}
                  onChange={(e) => setCustomBudget(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* <div className="note">Category sets the triangle and texture budget models are validated against.</div> */}
        </div>
        <div className="mfoot">
          <button type="button" className="btn btn-sec" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-pri">
            Create project
          </button>
        </div>
      </form>
    </Modal>
  );
};
