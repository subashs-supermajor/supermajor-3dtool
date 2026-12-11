import React from 'react';
import { Modal } from '../common/Modal';
import { TrashIcon, CloseIcon } from '../icons';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title?: string;
  itemName: string;
  itemType?: string;
  message?: React.ReactNode;
  /** Confirm button text; defaults to "Delete {itemType}". */
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title = 'Delete Project',
  itemName,
  itemType = 'project',
  message,
  confirmLabel,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div style={{ padding: '20px 22px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              background: 'var(--red-bg, #F9EBE9)',
              color: 'var(--red, #B23B2E)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <TrashIcon size={18} />
          </div>

          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              {title}
            </h3>
            <p
              style={{
                fontSize: '12.5px',
                color: 'var(--ink-2)',
                lineHeight: 1.45,
                marginTop: '6px',
                marginBottom: 0,
              }}
            >
              {message || (
                <>
                  Are you sure you want to delete <strong style={{ color: 'var(--ink)' }}>"{itemName}"</strong>?
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div
        className="mfoot"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '8px',
          padding: '12px 22px',
          background: 'var(--bg, #F7F5F1)',
          borderTop: '1px solid var(--line)',
        }}
      >
        <button type="button" className="btn btn-sec" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          style={{
            background: 'var(--red, #B23B2E)',
            color: '#ffffff',
            fontWeight: 600,
          }}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel || `Delete ${itemType}`}
        </button>
      </div>
    </Modal>
  );
};
