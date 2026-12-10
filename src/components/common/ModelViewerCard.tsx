import React, { useRef, useState, useEffect } from 'react';
import { ModelItem } from '../../types';
import { MoreDotsIcon, EyeIcon, ArchiveIcon, CloseIcon } from '../icons';
import { Menu } from './Menu';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';
import { useStore } from '../../state/store';
import { getOrRestoreLiveBlobUrl, isLiveBlobUrl } from '../../services/db/modelStorage';
import { formatLastWorked } from '../../utils/dateFormat';
import { getDefaultProjectModelSrc } from '../../utils/modelFallback';

interface ModelCardProps {
  model: ModelItem;
  isArchived?: boolean;
  onOpen: (modelId: string) => void;
  onPreview: (modelId: string) => void;
}

export const ModelViewerCard: React.FC<ModelCardProps> = ({ model, isArchived, onOpen, onPreview }) => {
  const { duplicateModel, archiveModel, restoreModel, moveModelToBin } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  const hasImportedModel = Boolean(model.src && model.src.trim() !== '');
  const [cardSrc, setCardSrc] = useState<string>(() => {
    if (!hasImportedModel) return '';
    if (model.src && !model.src.startsWith('blob:')) return model.src;
    if (isLiveBlobUrl(model.src)) return model.src;
    return '';
  });

  useEffect(() => {
    let isCancelled = false;
    const resolve = async () => {
      if (!hasImportedModel) {
        if (!isCancelled) setCardSrc('');
        return;
      }
      if (model.src && (!model.src.startsWith('blob:') || isLiveBlobUrl(model.src))) {
        if (!isCancelled) setCardSrc(model.src);
        return;
      }
      if (model.id) {
        const liveUrl = await getOrRestoreLiveBlobUrl(model.id);
        if (liveUrl && !isCancelled) {
          setCardSrc(liveUrl);
          return;
        }
      }
      if (!isCancelled) {
        setCardSrc(getDefaultProjectModelSrc(model.pname, model.name));
      }
    };
    resolve();
    return () => {
      isCancelled = true;
    };
  }, [hasImportedModel, model.src, model.id, model.pname, model.name]);

  const savedImage =
    model.customImage ||
    model.thumbnail ||
    model.cfg?.variants?.[0]?.customImage ||
    model.cfg?.variants?.[0]?.thumbnail ||
    '';

  const getStatusChip = (status: string) => {
    if (isArchived) {
      return (
        <span className="chip" style={{ background: 'rgba(243,156,18,0.12)', color: 'var(--yellow, #d35400)' }}>
          <span className="dot" style={{ background: 'var(--yellow, #d35400)' }} />
          Archived
        </span>
      );
    }

    switch (status) {
      case 'published':
        return (
          <span className="chip live">
            <span className="dot" />
            Published
          </span>
        );
      case 'processing':
        return (
          <span className="chip proc">
            <span className="dot" />
            Processing
          </span>
        );
      default:
        return (
          <span className="chip">
            <span className="dot" />
            Draft
          </span>
        );
    }
  };

  const menuItems = isArchived
    ? [
        {
          text: 'Open in editor',
          run: () => onOpen(model.id),
        },
        {
          text: 'Preview',
          icon: <EyeIcon size={14} />,
          run: () => onPreview(model.id),
        },
        { sep: true },
        {
          text: 'Unarchive',
          icon: <ArchiveIcon size={14} />,
          run: () => restoreModel(model.id),
        },
        {
          text: 'Move to Recycle bin',
          icon: <CloseIcon size={14} />,
          danger: true,
          run: () => setConfirmDeleteOpen(true),
        },
      ]
    : [
        {
          text: 'Open in editor',
          run: () => onOpen(model.id),
        },
        {
          text: 'Preview',
          icon: <EyeIcon size={14} />,
          run: () => onPreview(model.id),
        },
        {
          text: 'Duplicate',
          run: () => duplicateModel(model.id),
        },
        { sep: true },
        {
          text: 'Archive',
          icon: <ArchiveIcon size={14} />,
          run: () => archiveModel(model.id),
        },
        {
          text: 'Move to Recycle bin',
          icon: <CloseIcon size={14} />,
          danger: true,
          run: () => setConfirmDeleteOpen(true),
        },
      ];

  return (
    <div
      className="card"
      style={{ cursor: 'pointer' }}
      role="link"
      tabIndex={0}
      aria-label={`Open ${model.name} in editor`}
      onClick={() => onOpen(model.id)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen(model.id);
        }
      }}
    >
      <div className="thumb">
        <div className="badge">{getStatusChip(model.status)}</div>
        <button
          ref={moreBtnRef}
          className="more"
          aria-label={`Options for ${model.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen(true);
          }}
        >
          <MoreDotsIcon size={14} />
        </button>
        {hasImportedModel && savedImage ? (
          // The image saved from the editor (its lighting, colours and materials).
          <img
            src={savedImage}
            alt={model.name}
            draggable={false}
            style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
          />
        ) : hasImportedModel && cardSrc ? (
          <model-viewer
            src={cardSrc}
            camera-orbit="28deg 74deg 115%"
            camera-target="auto auto auto"
            environment-image="neutral"
            shadow-intensity="0.35"
            shadow-softness="0.9"
            exposure="1"
            interaction-prompt="none"
            loading="lazy"
            disable-zoom
            // disable-pan
            style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
            alt={model.name}
          />
        ) : (
          <span style={{ color: 'var(--ink-3)', fontSize: '11px' }}>Empty</span>
        )}
      </div>
      <div className="meta">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <div className="nm" title={model.name} style={{ flex: 1 }}>
            {model.name}
          </div>
          {isArchived && (
            <button
              className="btn btn-sec"
              style={{ height: '22px', fontSize: '10px', padding: '0 6px', flexShrink: 0 }}
              onClick={(e) => {
                e.stopPropagation();
                restoreModel(model.id);
              }}
              title="Restore model to active projects"
            >
              Unarchive
            </button>
          )}
        </div>
        <div className="sub">
          <span className="mono">{(model.mb || 0).toFixed(1)} MB</span>
          <span>·</span>
          <span title="Last worked date and time">{formatLastWorked(model.updated)}</span>
        </div>
      </div>

      <Menu
        isOpen={menuOpen}
        anchorEl={moreBtnRef.current}
        items={menuItems}
        align="right"
        onClose={() => setMenuOpen(false)}
      />

      <div onClick={(e) => e.stopPropagation()}>
        <ConfirmDeleteModal
          isOpen={confirmDeleteOpen}
          title="Move model to Recycle bin"
          itemName={model.name}
          itemType="model"
          confirmLabel="Move to Recycle bin"
          message={
            <>
              <strong style={{ color: 'var(--ink)' }}>"{model.name}"</strong> will be removed from {isArchived ? 'Archived' : 'its project'}.
              {' ' + 'It stays in the Recycle bin for 30 days, and you can restore it from there until then.'}
            </>
          }
          onClose={() => setConfirmDeleteOpen(false)}
          onConfirm={() => moveModelToBin(model.id)}
        />
      </div>
    </div>
  );
};
