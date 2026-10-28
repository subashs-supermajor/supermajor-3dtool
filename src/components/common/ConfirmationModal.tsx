import React from 'react';
import { Modal } from './Modal';
import { AlertTriangleIcon } from '../icons';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDanger = false,
  onConfirm,
  onClose,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="mhead">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isDanger && (
            <span style={{ color: 'var(--red)' }}>
              <AlertTriangleIcon size={18} />
            </span>
          )}
          <h3>{title}</h3>
        </div>
      </div>
      <div className="mbody">
        <p style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: 1.6 }}>{message}</p>
      </div>
      <div className="mfoot">
        <button type="button" className="btn btn-sec" onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn ${isDanger ? 'btn-pri' : 'btn-pri'}`}
          style={isDanger ? { background: 'var(--red)', color: '#fff' } : undefined}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
