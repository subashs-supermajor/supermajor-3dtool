import React from 'react';
import { Modal } from './Modal';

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
  onConfirm,
  onClose,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="mhead">
        <h3>{title}</h3>
      </div>
      <div className="mbody">
        <p style={{ fontSize: '12.5px', color: 'var(--ink-2)', lineHeight: 1.55, margin: 0 }}>
          {message}
        </p>
      </div>
      <div className="mfoot">
        <button type="button" className="btn btn-sec" onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="btn btn-pri"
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
