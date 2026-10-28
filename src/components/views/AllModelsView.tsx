import React from 'react';
import { ModelViewerCard } from '../common/ModelViewerCard';
import { useStore } from '../../state/store';

interface AllModelsViewProps {
  searchQuery: string;
  onOpenModel: (modelId: string) => void;
  onPreviewModel: (modelId: string) => void;
}

export const AllModelsView: React.FC<AllModelsViewProps> = ({
  searchQuery,
  onOpenModel,
  onPreviewModel,
}) => {
  const { getAllModels, projects } = useStore();
  const models = getAllModels();

  const filtered = models.filter((m) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || (m.pname && m.pname.toLowerCase().includes(q));
  });

  return (
    <div>
      <div className="phead">
        <div>
          <h1>All models</h1>
          <div className="sub">
            {models.length} across {projects.length} projects
          </div>
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="grid g4">
          {filtered.map((m) => (
            <ModelViewerCard
              key={m.id}
              model={m}
              onOpen={onOpenModel}
              onPreview={onPreviewModel}
            />
          ))}
        </div>
      ) : (
        <div className="empty">
          <h3>No models found</h3>
          <p>Try searching for a different keyword or upload a new model into a project.</p>
        </div>
      )}
    </div>
  );
};
