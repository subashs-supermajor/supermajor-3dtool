import React, { useState, useEffect, useRef } from 'react';
import { ProjectItem } from '../../types';
import { useStore } from '../../state/store';
import { copyToClipboard } from '../../utils/clipboard';

interface SharePopoverProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  project: ProjectItem;
  cleanPublicUrl: string;
  isPublishing: boolean;
  publishBtnState: 'idle' | 'publishing' | 'updating' | 'updated_success';
  onToggleShareToWeb: (enabled: boolean) => void;
  onTogglePrivateRestrict?: (enabled: boolean) => void;
  onUpdateAllChanges: () => void;
  isShareToWeb: boolean;
  isPrivateRestrictOn?: boolean;
}

export const SharePopover: React.FC<SharePopoverProps> = ({
  isOpen,
  anchorEl,
  onClose,
  project,
  cleanPublicUrl,
  isPublishing,
  publishBtnState,
  onToggleShareToWeb,
  onTogglePrivateRestrict,
  onUpdateAllChanges,
  isShareToWeb,
  isPrivateRestrictOn: propIsPrivateRestrictOn,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number }>({ x: -9999, y: -9999 });
  const [isMoreOptionsOpen, setIsMoreOptionsOpen] = useState(true);
  const [isPrivateRestrictOn, setIsPrivateRestrictOn] = useState<boolean>(
    propIsPrivateRestrictOn !== undefined
      ? propIsPrivateRestrictOn
      : Boolean(project.isPrivateRestrictOn)
  );
  const [isCloningOn, setIsCloningOn] = useState(false);
  const [copiedBtn, setCopiedBtn] = useState<'link' | 'embed' | 'iframe' | 'framer' | 'figma' | null>(null);
  const { showToast } = useStore();

  useEffect(() => {
    if (propIsPrivateRestrictOn !== undefined) {
      setIsPrivateRestrictOn(propIsPrivateRestrictOn);
    } else if (project.isPrivateRestrictOn !== undefined) {
      setIsPrivateRestrictOn(Boolean(project.isPrivateRestrictOn));
    }
  }, [propIsPrivateRestrictOn, project.isPrivateRestrictOn]);

  // Position popover below anchorEl aligned to right
  useEffect(() => {
    if (!isOpen || !anchorEl || !popoverRef.current) return;

    const r = anchorEl.getBoundingClientRect();
    const pr = popoverRef.current.getBoundingClientRect();

    let x = r.right - pr.width;
    x = Math.min(Math.max(12, x), window.innerWidth - pr.width - 12);

    let y = r.bottom + 8;
    if (y + pr.height > window.innerHeight - 12) {
      y = r.top - pr.height - 8;
    }
    if (y < 12) y = 12;

    setCoords({ x, y });
  }, [isOpen, anchorEl, isShareToWeb, isMoreOptionsOpen]);

  // Click outside & Escape handling
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        anchorEl &&
        !anchorEl.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorEl, onClose]);

  if (!isOpen) return null;

  // Resolve the public URL ensuring it is fully qualified and matches the current hosted origin
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const resolvedPublicUrl = (() => {
    if (cleanPublicUrl && cleanPublicUrl.trim().length > 0) {
      if (cleanPublicUrl.startsWith('http://') || cleanPublicUrl.startsWith('https://')) {
        try {
          const u = new URL(cleanPublicUrl);
          if (origin && u.origin !== origin) {
            return `${origin}${u.pathname}${u.search}`;
          }
          return cleanPublicUrl;
        } catch {
          return cleanPublicUrl;
        }
      }
      return `${origin}${cleanPublicUrl.startsWith('/') ? '' : '/'}${cleanPublicUrl}`;
    }
    if (project.ownerUsername && project.projectSlug) {
      return `${origin}/${project.ownerUsername}/${project.projectSlug}`;
    }
    return `${origin}/e/${project.id}`;
  })();

  const getEmbedUrl = () => {
    const sep = resolvedPublicUrl.includes('?') ? '&' : '?';
    return `${resolvedPublicUrl}${sep}embed=true`;
  };

  const triggerCopyFeedback = (btn: 'link' | 'embed' | 'iframe' | 'framer' | 'figma') => {
    setCopiedBtn(btn);
    setTimeout(() => {
      setCopiedBtn((curr) => (curr === btn ? null : curr));
    }, 2000);
  };

  const handleCopyLink = async () => {
    const success = await copyToClipboard(resolvedPublicUrl);
    if (success) {
      showToast('Link copied to clipboard');
      triggerCopyFeedback('link');
    } else {
      showToast('Failed to copy link');
    }
  };

  const handleCopyEmbedLink = async () => {
    const embedUrl = getEmbedUrl();
    const success = await copyToClipboard(embedUrl);
    if (success) {
      showToast('Embed link copied to clipboard');
      triggerCopyFeedback('embed');
    } else {
      showToast('Failed to copy embed link');
    }
  };

  const handleCopyIframeCode = async () => {
    const embedUrl = getEmbedUrl();
    const iframeCode = `<iframe src="${embedUrl}" width="100%" height="600" frameborder="0" allow="camera; gyroscope; accelerometer; xr-spatial-tracking; fullscreen" allowfullscreen style="border: none; border-radius: 8px;"></iframe>`;
    const success = await copyToClipboard(iframeCode);
    if (success) {
      showToast('Iframe code copied to clipboard');
      triggerCopyFeedback('iframe');
    } else {
      showToast('Failed to copy iframe code');
    }
  };

  const handleCopyToFramer = async () => {
    const embedUrl = getEmbedUrl();
    const success = await copyToClipboard(embedUrl);
    if (success) {
      showToast('Framer link copied to clipboard');
      triggerCopyFeedback('framer');
    } else {
      showToast('Failed to copy Framer link');
    }
  };

  const handleCopyToFigma = async () => {
    const embedUrl = getEmbedUrl();
    const success = await copyToClipboard(embedUrl);
    if (success) {
      showToast('Figma link copied to clipboard');
      triggerCopyFeedback('figma');
    } else {
      showToast('Failed to copy Figma link');
    }
  };

  return (
    <div
      ref={popoverRef}
      style={{
        position: 'fixed',
        left: `${coords.x}px`,
        top: `${coords.y}px`,
        width: '390px',
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e5e7eb',
        boxShadow: '0 10px 30px -4px rgba(0, 0, 0, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.05)',
        padding: '18px 20px',
        zIndex: 9999,
        color: '#111827',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        boxSizing: 'border-box',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Row 1: Share to Web Header & Primary Toggle */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#111827', lineHeight: 1.0 }}>
            Share to Web
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
            <span style={{ fontSize: '10px', color: '#6b7280', lineHeight: 1.0 }}>
              {isShareToWeb
                ? isPrivateRestrictOn
                  ? 'Private link - Workspace members with link can access'
                  : 'Public link - Anyone with the link can access'
                : 'Anyone with the link can access this project'}
            </span>
          </div>
        </div>

        {/* Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={isShareToWeb}
          onClick={() => onToggleShareToWeb(!isShareToWeb)}
          style={{
            position: 'relative',
            width: '36px',
            height: '18px',
            borderRadius: '9999px',
            backgroundColor: isShareToWeb ? '#C05621' : '#d1d5db',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            outline: 'none',
            flexShrink: 0,
            transition: 'background-color 0.2s ease',
          }}
          title={isShareToWeb ? 'Turn off public sharing' : 'Turn on public sharing'}
        >
          <span
            style={{
              position: 'absolute',
              top: '2px',
              left: '2px',
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
              transform: isShareToWeb ? 'translateX(18px)' : 'translateX(0px)',
              transition: 'transform 0.2s ease',
            }}
          />
        </button>
      </div>

      {/* When Share to Web is ON -> Display Image 4 Content */}
      {isShareToWeb && (
        <div style={{ marginTop: '16px' }}>
          {/* Row 2: Private link - restrict access */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#9ca3af', lineHeight: 1.0 }}>
                Private link - restrict access
              </span>
              <span style={{ fontSize: '10px', color: '#c4c8cf', marginTop: '2px', lineHeight: 1.0 }}>
                Only workspace members can view shared links
              </span>
            </div> */}

            {/* <button
              type="button"
              role="switch"
              aria-checked={isPrivateRestrictOn}
              onClick={() => {
                const nextVal = !isPrivateRestrictOn;
                setIsPrivateRestrictOn(nextVal);
                onTogglePrivateRestrict?.(nextVal);
              }}
              style={{
                position: 'relative',
                width: '35px',
                height: '15px',
                borderRadius: '9999px',
                backgroundColor: isPrivateRestrictOn ? '#C05621' : '#d1d5db',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                outline: 'none',
                flexShrink: 0,
                transition: 'background-color 0.2s ease',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '2px',
                  left: '2px',
                  width: '11px',
                  height: '11px',
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
                  transform: isPrivateRestrictOn ? 'translateX(18px)' : 'translateX(0px)',
                  transition: 'transform 0.2s ease',
                }}
              />
            </button> */}
          </div>

          {/* Row 3: Action Buttons (Copy link & Update all changes) */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button
              type="button"
              onClick={handleCopyLink}
              style={{
                flex: 1,
                height: '34px',
                backgroundColor: copiedBtn === 'link' ? '#ecfdf5' : '#f3f4f6',
                color: copiedBtn === 'link' ? '#059669' : '#111827',
                border: copiedBtn === 'link' ? '1px solid #a7f3d0' : 'none',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (copiedBtn !== 'link') e.currentTarget.style.backgroundColor = '#e5e7eb';
              }}
              onMouseLeave={(e) => {
                if (copiedBtn !== 'link') e.currentTarget.style.backgroundColor = '#f3f4f6';
              }}
            >
              {copiedBtn === 'link' ? 'Copied ✓' : 'Copy link'}
            </button>

            <button
              type="button"
              onClick={onUpdateAllChanges}
              disabled={isPublishing || publishBtnState === 'updated_success'}
              style={{
                flex: 1,
                height: '34px',
                backgroundColor: publishBtnState === 'updated_success' ? '#C05621' : '#f3f4f6',
                color: publishBtnState === 'updated_success' ? '#ffffff' : '#111827',
                border: 'none',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 500,
                cursor: isPublishing ? 'wait' : 'pointer',
                opacity: isPublishing ? 0.8 : 1,
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (!isPublishing && publishBtnState !== 'updated_success') {
                  e.currentTarget.style.backgroundColor = '#e5e7eb';
                }
              }}
              onMouseLeave={(e) => {
                if (!isPublishing && publishBtnState !== 'updated_success') {
                  e.currentTarget.style.backgroundColor = '#f3f4f6';
                }
              }}
            >
              {publishBtnState === 'updating' || publishBtnState === 'publishing'
                ? 'Updating…'
                : publishBtnState === 'updated_success'
                  ? 'Updated ✓'
                  : 'Update all changes'}
            </button>
          </div>

          {/* Row 4: More sharing options Toggle Header */}
          <div
            onClick={() => setIsMoreOptionsOpen(!isMoreOptionsOpen)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '18px',
              paddingTop: '14px',
              borderTop: '1px solid #f3f4f6',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#111827' }}>
              More sharing options
            </span>
            <span style={{ fontSize: '10px', color: '#635a4bff', transition: 'transform 0.2s ease' }}>
              {isMoreOptionsOpen ? '▲' : '▼'}
            </span>
          </div>

          {/* Collapsible Content */}
          {isMoreOptionsOpen && (
            <div style={{ marginTop: '14px' }}>
              {/* Cloning toggle row */}
              {/* <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '11px', fontWeight: 500, color: '#9ca3af', lineHeight: 1.3 }}>
                    Cloning - allow duplicate as template
                  </span>
                  <span style={{ fontSize: '10px', color: '#c4c8cf', marginTop: '2px', lineHeight: 1.2 }}>
                    Anyone with the link can clone this project
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isCloningOn}
                  onClick={() => setIsCloningOn(!isCloningOn)}
                  style={{
                    position: 'relative',
                    width: '35px',
                    height: '15px',
                    borderRadius: '9999px',
                    backgroundColor: isCloningOn ? '#C05621' : '#d1d5db',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0,
                    outline: 'none',
                    flexShrink: 0,
                    transition: 'background-color 0.2s ease',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: '2px',
                      left: '2px',
                      width: '11px',
                      height: '11px',
                      borderRadius: '50%',
                      backgroundColor: '#ffffff',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
                      transform: isCloningOn ? 'translateX(18px)' : 'translateX(0px)',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                </button>
              </div> */}

              {/* 2x2 Grid of Sharing & Embed Buttons */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  marginTop: '12px',
                }}
              >
                <button
                  type="button"
                  onClick={handleCopyEmbedLink}
                  style={{
                    height: '34px',
                    backgroundColor: copiedBtn === 'embed' ? '#ecfdf5' : '#f3f4f6',
                    color: copiedBtn === 'embed' ? '#059669' : '#111827',
                    border: copiedBtn === 'embed' ? '1px solid #a7f3d0' : 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (copiedBtn !== 'embed') e.currentTarget.style.backgroundColor = '#e5e7eb';
                  }}
                  onMouseLeave={(e) => {
                    if (copiedBtn !== 'embed') e.currentTarget.style.backgroundColor = '#f3f4f6';
                  }}
                >
                  {copiedBtn === 'embed' ? 'Copied ✓' : 'Copy embed link'}
                </button>

                <button
                  type="button"
                  onClick={handleCopyIframeCode}
                  style={{
                    height: '34px',
                    backgroundColor: copiedBtn === 'iframe' ? '#ecfdf5' : '#f3f4f6',
                    color: copiedBtn === 'iframe' ? '#059669' : '#111827',
                    border: copiedBtn === 'iframe' ? '1px solid #a7f3d0' : 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (copiedBtn !== 'iframe') e.currentTarget.style.backgroundColor = '#e5e7eb';
                  }}
                  onMouseLeave={(e) => {
                    if (copiedBtn !== 'iframe') e.currentTarget.style.backgroundColor = '#f3f4f6';
                  }}
                >
                  {copiedBtn === 'iframe' ? 'Copied ✓' : 'Copy iframe code'}
                </button>

                {/* Copy to Framer */}
                <button
                  type="button"
                  onClick={handleCopyToFramer}
                  style={{
                    height: '34px',
                    backgroundColor: copiedBtn === 'framer' ? '#ecfdf5' : '#f3f4f6',
                    color: copiedBtn === 'framer' ? '#059669' : '#111827',
                    border: copiedBtn === 'framer' ? '1px solid #a7f3d0' : 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (copiedBtn !== 'framer') e.currentTarget.style.backgroundColor = '#e5e7eb';
                  }}
                  onMouseLeave={(e) => {
                    if (copiedBtn !== 'framer') e.currentTarget.style.backgroundColor = '#f3f4f6';
                  }}
                >
                  <svg width="12" height="15" viewBox="0 0 14 21" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M0 0H14V7H7L0 0Z" fill={copiedBtn === 'framer' ? '#059669' : '#C05621'} />
                    <path d="M0 7H7L14 14H0V7Z" fill={copiedBtn === 'framer' ? '#059669' : '#C05621'} />
                    <path d="M0 14H7V21L0 14Z" fill={copiedBtn === 'framer' ? '#059669' : '#C05621'} />
                  </svg>
                  <span>{copiedBtn === 'framer' ? 'Copied ✓' : 'Copy to Framer'}</span>
                </button>

                {/* Copy to Figma */}
                <button
                  type="button"
                  onClick={handleCopyToFigma}
                  style={{
                    height: '34px',
                    backgroundColor: copiedBtn === 'figma' ? '#ecfdf5' : '#f3f4f6',
                    color: copiedBtn === 'figma' ? '#059669' : '#111827',
                    border: copiedBtn === 'figma' ? '1px solid #a7f3d0' : 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (copiedBtn !== 'figma') e.currentTarget.style.backgroundColor = '#e5e7eb';
                  }}
                  onMouseLeave={(e) => {
                    if (copiedBtn !== 'figma') e.currentTarget.style.backgroundColor = '#f3f4f6';
                  }}
                >
                  <svg width="10" height="15" viewBox="0 0 38 57" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="#1ABCFE" />
                    <path d="M0 47.5C0 42.2533 4.25329 38 9.5 38H19V47.5C19 52.7467 14.7467 57 9.5 57C4.25329 57 0 52.7467 0 47.5Z" fill="#0ACF83" />
                    <path d="M19 0V19H28.5C33.7467 19 38 14.7467 38 9.5C38 4.25329 33.7467 0 28.5 0H19Z" fill="#FF7262" />
                    <path d="M0 9.5C0 14.7467 4.25329 19 9.5 19H19V0H9.5C4.25329 0 0 4.25329 0 9.5Z" fill="#F24E1E" />
                    <path d="M0 28.5C0 33.7467 4.25329 38 9.5 38H19V19H9.5C4.25329 19 0 23.2533 0 28.5Z" fill="#A259FF" />
                  </svg>
                  <span>{copiedBtn === 'figma' ? 'Copied ✓' : 'Copy to Figma'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
