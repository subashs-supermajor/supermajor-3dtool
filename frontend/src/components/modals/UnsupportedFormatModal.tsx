import React from 'react';
import { Modal } from '../common/Modal';
import { UploadIcon } from '../icons';

interface UnsupportedFormatModalProps {
  isOpen: boolean;
  fileName: string;
  onClose: () => void;
  projectColor?: string;
}

export const UnsupportedFormatModal: React.FC<UnsupportedFormatModalProps> = ({
  isOpen,
  fileName,
  onClose,
  projectColor = 'var(--accent, #C05621)',
}) => {
  if (!isOpen) return null;

  // Extract file extension without dot
  const lastDot = fileName.lastIndexOf('.');
  const ext = lastDot !== -1 && lastDot < fileName.length - 1
    ? fileName.substring(lastDot + 1).toLowerCase()
    : '';

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth={440}>
      <div className="mhead" style={{ padding: '20px 22px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--accent-bg, #FBEEE5)',
                color: projectColor,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <UploadIcon size={16} />
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: '16px',
                fontWeight: 600,
                color: 'var(--ink, #16150F)',
                letterSpacing: '-0.02em',
                fontFamily: "'Bricolage Grotesque', sans-serif",
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              Importing {fileName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink-3, #8B857A)',
              cursor: 'pointer',
              fontSize: '16px',
              lineHeight: 1,
              padding: '6px',
              borderRadius: '6px',
              display: 'grid',
              placeItems: 'center',
              marginLeft: '12px',
              flexShrink: 0,
              transition: 'color var(--fast), background var(--fast)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--ink, #16150F)';
              e.currentTarget.style.background = 'var(--sunken, #EFEBE3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--ink-3, #8B857A)';
              e.currentTarget.style.background = 'none';
            }}
          >
            ✕
          </button>
        </div>
      </div>

      <div className="mbody" style={{ padding: '16px 22px 20px' }}>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--ink-2, #57534A)',
            lineHeight: 1.55,
            margin: '0 0 6px',
          }}
        >
          We do not support import of {ext ? <strong style={{ color: 'var(--ink, #16150F)' }}>{ext}</strong> : 'this'} file format
        </p>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--ink-2, #57534A)',
            lineHeight: 1.55,
            margin: '0 0 8px',
          }}
        >
          Check out complete list of the supported file formats{' '}
          <a
            href="https://www.khronos.org/gltf/"
            target="_blank"
            rel="noopener noreferrer"
            title="Supported 3D formats: .glb, .gltf"
            style={{
              color: projectColor,
              textDecoration: 'underline',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            here..
          </a>
        </p>
        <p
          style={{
            fontSize: '12px',
            color: 'var(--ink-3, #8B857A)',
            margin: '10px 0 0',
          }}
        >
          <a
            href="mailto:support@supermajor.io"
            style={{ color: 'inherit', textDecoration: 'none' }}
            onMouseEnter={(e) => (e.currentTarget.style.textDecoration = 'underline')}
            onMouseLeave={(e) => (e.currentTarget.style.textDecoration = 'none')}
          >
            Contact us for more info
          </a>
        </p>
      </div>

      <div
        className="mfoot"
        style={{
          padding: '12px 22px',
          display: 'flex',
          justifyContent: 'flex-end',
          background: 'var(--bg, #F7F5F1)',
          borderTop: '1px solid var(--line, #E5E0D6)',
        }}
      >
        <button
          type="button"
          className="btn btn-pri"
          onClick={onClose}
          style={{
            background: '#C05621',
            borderColor: '#C05621',
            color: '#ffffff',
            padding: '8px 22px',
            fontSize: '13px',
            fontWeight: 600,
            borderRadius: 'var(--r-sm, 6px)',
            cursor: 'pointer',
          }}
        >
          I Understand
        </button>
      </div>
    </Modal>
  );
};
