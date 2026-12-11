import React from 'react';
import { ModelViewerCard } from '../common/ModelViewerCard';
import { useStore } from '../../state/store';

interface ArchivedViewProps {
  onOpenModel: (modelId: string) => void;
  onPreviewModel: (modelId: string) => void;
}

export const ArchivedView: React.FC<ArchivedViewProps> = ({ onOpenModel, onPreviewModel }) => {
  const { archived } = useStore();

  return (
    <div>
      <div className="phead">
        <div>
          <h1>Archived</h1>
          <div className="sub">Models removed from projects but not deleted.</div>
        </div>
      </div>

      {archived && archived.length > 0 ? (
        <div className="grid g4">
          {archived.map((m) => (
            <ModelViewerCard
              key={m.id}
              model={m}
              isArchived={true}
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
