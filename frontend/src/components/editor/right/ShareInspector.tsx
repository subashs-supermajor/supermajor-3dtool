import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ModelItem, SceneConfig } from '../../../types';
import { ShareIcon, CloseIcon } from '../../icons';
import { useStore } from '../../../state/store';
import { useAuth } from '../../../context/AuthContext';
import { retryPublishToS3 } from '../../../services/publishService';
import { normalizeDomain } from '../../../utils/domainSecurity';
import { Copy, ExternalLink } from 'lucide-react';
import { copyToClipboard } from '../../../utils/clipboard';
import { getPublicPath } from '../../../utils/slugify';

function syncDomainToPublishedCache(projectId?: string, projectSlug?: string, updatedDomains?: string[]) {
  if (!updatedDomains || typeof window === 'undefined') return;
  const keysToUpdate: string[] = [];
  if (projectId) {
    keysToUpdate.push(`sm_published_cache_${projectId}`);
    keysToUpdate.push(`published_project::${projectId}`);
  }
  if (projectSlug) {
    keysToUpdate.push(`sm_published_cache_${projectSlug}`);
    keysToUpdate.push(`published_project::${projectSlug}`);
  }

  keysToUpdate.forEach((key) => {
    try {
      const stored = sessionStorage.getItem(key) || localStorage.getItem(key);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.models)) {
          parsed.models.forEach((m: any) => {
            if (m.cfg) {
              m.cfg.embed = { ...(m.cfg.embed || {}), domains: updatedDomains };
            }
          });
          sessionStorage.setItem(key, JSON.stringify(parsed));
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      }
    } catch { }
  });
}

interface ShareInspectorProps {
  model: ModelItem;
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
}

export const ShareInspector: React.FC<ShareInspectorProps> = ({
  model,
  config,
  onUpdateConfig,
}) => {
  const { projects, updateModel, publishProject, updateProjectPublishStatus, showToast } = useStore();
  const { currentUser } = useAuth();
  const [newDomain, setNewDomain] = useState('');
  const [isRetrying, setIsRetrying] = useState(false);

  // Published viewer is project-scoped (/e/:projectId or /:username/:slug)
  const projectId = model.pid || model.id;
  const project = (projects || []).find((p) => p.id === projectId);

  const cleanPath = project?.ownerUsername && project?.projectSlug
    ? getPublicPath(project.ownerUsername, project.projectSlug, model.publicSlug)
    : (project?.publicUrl?.startsWith('/') ? project.publicUrl : `/e/${projectId}`);

  const publicUrl = (() => {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    if (project?.ownerUsername && project?.projectSlug) {
      return `${origin}${cleanPath}`;
    }
    if (project?.publicUrl?.startsWith('http://') || project?.publicUrl?.startsWith('https://')) {
      try {
        const u = new URL(project.publicUrl);
        return `${origin}${u.pathname}${u.search}`;
      } catch {
        return `${origin}${cleanPath}`;
      }
    }
    const path = project?.publicUrl?.startsWith('/') ? project.publicUrl : cleanPath;
    return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
  })();

  const embedUrl = `${publicUrl}${publicUrl.includes('?') ? '&' : '?'}embed=true`;
  const embedCode = `<iframe src="${embedUrl}" width="100%" height="600" frameborder="0" allow="camera; gyroscope; accelerometer; xr-spatial-tracking; fullscreen" allowfullscreen style="border: none; border-radius: 8px;"></iframe>`;
  const iframeCode = embedCode;
  const figmaCode = embedUrl;
  const arParam = config.activeVariant ? `?variant=${encodeURIComponent(config.activeVariant)}&mode=ar` : '?mode=ar';
  const projectArUrl = `${publicUrl}${arParam}`;
  const [copiedKey, setCopiedKey] = useState<'embed' | 'iframe' | 'figma' | null>(null);

  const handleCopyLink = async () => {
    await copyToClipboard(publicUrl);
    showToast('Public link copied');
  };

  const triggerCopyFeedback = (key: 'embed' | 'iframe' | 'figma') => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const handleCopyEmbedCode = async () => {
    await copyToClipboard(embedCode);
    showToast('Embed code copied');
    triggerCopyFeedback('embed');
  };

  const handleCopyIframeCode = async () => {
    await copyToClipboard(iframeCode);
    showToast('Iframe code copied');
    triggerCopyFeedback('iframe');
  };

  const handleCopyToFigma = async () => {
    await copyToClipboard(figmaCode);
    showToast('Figma link copied');
    triggerCopyFeedback('figma');
  };

  const handleRetry = async () => {
    if (!project) return;
    setIsRetrying(true);
    showToast('Retrying upload for sharing…');
    updateProjectPublishStatus(project.id, 'uploading');
    try {
      const { result } = await retryPublishToS3(project.id, currentUser || undefined);
      publishProject(project.id, {
        ...result,
        publishStatus: 'published',
        revision: result.revision,
      });
      showToast('✓ Project is now live and shareable.');
    } catch (err: any) {
      console.error('[ShareInspector] Retry upload failed:', err);
      updateProjectPublishStatus(project.id, 'failed');
      showToast('Sharing upload retry failed. You can try again.');
    } finally {
      setIsRetrying(false);
    }
  };

  const currentHostname = typeof window !== 'undefined' ? (window.location.hostname || 'localhost') : 'localhost';
  const isLocal = currentHostname === 'localhost' || currentHostname === '127.0.0.1' || currentHostname.startsWith('192.168.') || currentHostname.endsWith('.local');

  // Strip already present mock domains (aerobar.com, shop.aerobar.com)
  const cleanedDomains = (config.embed?.domains || []).filter(
    (d) => d !== 'aerobar.com' && d !== 'shop.aerobar.com'
  );

  // If in local, display default local domain of this project; if in live, display added domain(s)
  const activeDomains = isLocal && cleanedDomains.length === 0
    ? [normalizeDomain(currentHostname)]
    : cleanedDomains;

  // Auto-clean legacy mock domains and initialize local domain when running locally
  useEffect(() => {
    const rawList = config.embed?.domains || [];
    const hasMockDomains = rawList.some((d) => d === 'aerobar.com' || d === 'shop.aerobar.com');
    const filtered = rawList.filter((d) => d !== 'aerobar.com' && d !== 'shop.aerobar.com');

    let targetDomains = filtered;
    if (isLocal && (hasMockDomains || filtered.length === 0)) {
      const localDom = normalizeDomain(currentHostname);
      if (!targetDomains.some((d) => normalizeDomain(d) === localDom)) {
        targetDomains = [localDom, ...targetDomains];
      }
    }

    const isDifferent =
      hasMockDomains ||
      targetDomains.length !== rawList.length ||
      targetDomains.some((d, idx) => d !== rawList[idx]);

    if (isDifferent) {
      onUpdateConfig((c) => ({
        ...c,
        embed: {
          ...(c.embed || {}),
          domains: targetDomains,
        },
      }));

      if (project?.models) {
        project.models.forEach((m) => {
          if (m.id !== model.id) {
            updateModel(m.id, (prev) => ({
              ...prev,
              cfg: {
                ...(prev.cfg || {}),
                embed: {
                  ...(prev.cfg?.embed || {}),
                  domains: targetDomains,
                },
              } as SceneConfig,
            }));
          }
        });
      }

      syncDomainToPublishedCache(projectId, project?.projectSlug, targetDomains);
    }
  }, []);

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const d = normalizeDomain(newDomain);
    if (!d) return;
    const currentList = activeDomains.map(normalizeDomain);
    if (currentList.includes(d)) {
      showToast('Domain already in allowlist');
      return;
    }
    const updatedDomains = [...activeDomains, d];

    onUpdateConfig((c) => ({
      ...c,
      embed: {
        ...(c.embed || {}),
        domains: updatedDomains,
      },
    }));

    // Sync across all models in the project
    if (project?.models) {
      project.models.forEach((m) => {
        if (m.id !== model.id) {
          updateModel(m.id, (prev) => ({
            ...prev,
            cfg: {
              ...(prev.cfg || {}),
              embed: {
                ...(prev.cfg?.embed || {}),
                domains: updatedDomains,
              },
            } as SceneConfig,
          }));
        }
      });
    }

    // Immediately sync to cached published project
    syncDomainToPublishedCache(projectId, project?.projectSlug, updatedDomains);

    setNewDomain('');
    showToast(`Added ${d} to domain whitelist`);
  };

  const handleRemoveDomain = (domainToRemove: string) => {
    const updatedDomains = activeDomains.filter(
      (d) => normalizeDomain(d) !== normalizeDomain(domainToRemove)
    );

    onUpdateConfig((c) => ({
      ...c,
      embed: {
        ...(c.embed || {}),
        domains: updatedDomains,
      },
    }));

    // Sync across all models in the project
    if (project?.models) {
      project.models.forEach((m) => {
        if (m.id !== model.id) {
          updateModel(m.id, (prev) => ({
            ...prev,
            cfg: {
              ...(prev.cfg || {}),
              embed: {
                ...(prev.cfg?.embed || {}),
                domains: updatedDomains,
              },
            } as SceneConfig,
          }));
        }
      });
    }

    // Immediately sync to cached published project
    syncDomainToPublishedCache(projectId, project?.projectSlug, updatedDomains);

    showToast(`Removed ${domainToRemove}`);
  };

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <ShareIcon size={14} />
        </div>
        <div>
          <h3>Share &amp; embed</h3>
          <div className="t">Delivery</div>
        </div>
      </div>

      <div className="rp-b">
        {/* Publication Status Notice */}
        {project?.publishStatus === 'uploading' && (
          <div
            style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              color: '#1d4ed8',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '11.5px',
              lineHeight: 1.4,
              marginBottom: '14px',
            }}
          >
            ⏳ <strong>Uploading for sharing…</strong> Local preview is ready immediately. External viewers will be able to access as soon as cloud upload finishes.
          </div>
        )}
        {project?.publishStatus === 'failed' && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '11.5px',
              lineHeight: 1.4,
              marginBottom: '14px',
            }}
          >
            <div style={{ marginBottom: '6px' }}>
              ⚠ <strong>Cloud sharing upload failed.</strong> The project is currently accessible only on this device.
            </div>
            <button
              type="button"
              className="btn btn-sec"
              disabled={isRetrying}
              onClick={handleRetry}
              style={{ fontSize: '11px', padding: '3px 8px', height: '24px' }}
            >
              {isRetrying ? 'Retrying…' : 'Retry Upload'}
            </button>
          </div>
        )}
        {project?.publishStatus === 'published' && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#15803d',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '11.5px',
              marginBottom: '14px',
            }}
          >
            ✓ <strong>Live &amp; shareable globally</strong>
          </div>
        )}

        <div className="grp">
          <div className="gh">Public live link</div>

          <div className="copyrow">
            <input type="text" readOnly value={publicUrl} />

            <button
              className="icon-btn"
              onClick={handleCopyLink}
              title="Copy link"
              aria-label="Copy link"
            >
              <Copy size={14} strokeWidth={2} />
            </button>

            <button
              className="icon-btn"
              onClick={() => window.open(publicUrl, "_blank", "noopener,noreferrer")}
              title="Open live published page"
              aria-label="Open live published page"
            >
              <ExternalLink size={14} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="grp">
          <div className="gh">QR code</div>
          <div className="qr">
            <QRCodeSVG
              id="share-inspector-qrcode"
              value={projectArUrl}
              size={96}
              style={{ width: '100%', height: '100%' }}
              level="M"
              includeMargin={false}
            />
          </div>
          <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--ink-3)', marginTop: '7px' }}>
            Scan to view 3D model & AR on mobile
          </div>
        </div>

        <div className="grp">
          <div className="gh">Embed</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            <button
              type="button"
              className="btn btn-sec"
              onClick={handleCopyEmbedCode}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 12px',
                height: '34px',
                fontSize: '12px',
                fontWeight: 500,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Copy size={13} strokeWidth={2} />
                <span>Copy embed link</span>
              </span>
              {copiedKey === 'embed' && (
                <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>Copied!</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn-sec"
              onClick={handleCopyIframeCode}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 12px',
                height: '34px',
                fontSize: '12px',
                fontWeight: 500,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Copy size={13} strokeWidth={2} />
                <span>Copy iframe code</span>
              </span>
              {copiedKey === 'iframe' && (
                <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>Copied!</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn-sec"
              onClick={handleCopyToFigma}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 12px',
                height: '34px',
                fontSize: '12px',
                fontWeight: 500,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Copy size={13} strokeWidth={2} />
                <span>Copy to Figma</span>
              </span>
              {copiedKey === 'figma' && (
                <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>Copied!</span>
              )}
            </button>
          </div>
        </div>

        <div className="grp">
          <div className="gh">Allowed domains</div>
          <div style={{ marginBottom: '8px' }}>
            {activeDomains.map((d, i) => (
              <div key={i} className="lrow">
                <span className="nm mono">{d}</span>
                <button
                  className="x"
                  title="Remove domain"
                  onClick={() => handleRemoveDomain(d)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            ))}
          </div>

          <form className="copyrow" onSubmit={handleAddDomain}>
            <input
              type="text"
              placeholder="Add a domain"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
            />
            <button type="submit" className="btn btn-sec">
              Add
            </button>
          </form>

          <div className="note">The embed renders only on these domains.</div>
        </div>
      </div>
    </div>
  );
};
