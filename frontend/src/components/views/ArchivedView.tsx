import React, { useState } from 'react';
import { ModelViewerCard } from '../common/ModelViewerCard';
import { useStore } from '../../state/store';
import { CheckCircleIcon, RotateCcwIcon, RotateCwIcon } from '../icons';

interface ArchivedViewProps {
  onOpenModel: (modelId: string) => void;
  onPreviewModel: (modelId: string) => void;
}

export const ArchivedView: React.FC<ArchivedViewProps> = ({ onOpenModel, onPreviewModel }) => {
  const { archived, restoreModels, refreshProjects, showToast } = useStore();
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const items = archived || [];
  const selectedList = items.filter((m) => selectedIds.has(m.id)).map((m) => m.id);
  const allSelected = items.length > 0 && selectedList.length === items.length;

  const toggleSelected = (modelId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(modelId)) next.delete(modelId);
      else next.add(modelId);
      return next;
    });
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleUnarchiveSelected = () => {
    if (selectedList.length === 0) return;
    restoreModels(selectedList);
    exitSelectMode();
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    refreshProjects?.();
    setTimeout(() => {
      setIsRefreshing(false);
      showToast('Archived models refreshed');
    }, 350);
  };

  return (
    <div>
      <div className="phead" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h1>Archived</h1>
          <div className="sub">Models removed from projects but not deleted.</div>
        </div>

        {selectMode ? (
          <div className="select-bar" role="toolbar" aria-label="Selected archived models">
            <span className="select-bar__count" aria-live="polite">
              {selectedList.length} selected
            </span>
            <button
              type="button"
              className="btn btn-sec select-bar__btn"
              onClick={() => setSelectedIds(allSelected ? new Set() : new Set(items.map((m) => m.id)))}
              disabled={items.length === 0}
            >
              {allSelected ? 'Clear' : 'Select all'}
            </button>
            <button
              type="button"
              className="btn btn-pri select-bar__btn"
              onClick={handleUnarchiveSelected}
              disabled={selectedList.length === 0}
            >
              {/* <RotateCcwIcon size={13} /> */}
              <span>Unarchive</span>
            </button>
            <button type="button" className="btn btn-sec select-bar__btn" onClick={exitSelectMode}>
              Done
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sec select-bar__btn"
              onClick={() => setSelectMode(true)}
              disabled={items.length === 0}
              title="Select archived models to unarchive them together"
            >
              <CheckCircleIcon size={13} />
              <span>Select</span>
            </button>
            <button
              type="button"
              className="btn btn-sec select-bar__btn"
              onClick={handleRefresh}
              title="Refresh archived models"
            >
              <RotateCwIcon
                size={13}
                style={{
                  transition: 'transform 0.35s ease',
                  transform: isRefreshing ? 'rotate(360deg)' : 'none',
                }}
              />
              <span>Refresh</span>
            </button>
          </div>
        )}
      </div>

      {items.length > 0 ? (
        <div className="grid g4">
          {items.map((m) => (
            <ModelViewerCard
              key={m.id}
              model={m}
              isArchived={true}
              selectMode={selectMode}
              isSelected={selectedIds.has(m.id)}
              onToggleSelect={toggleSelected}
              onOpen={onOpenModel}
              onPreview={onPreviewModel}
            />
          ))}
        </div>
      ) : (
        <div className="empty">
          <h3>Nothing archived</h3>
          <p>Archived models keep their embed links live but stop appearing in active projects.</p>
        </div>
      )}
    </div>
  );
};
