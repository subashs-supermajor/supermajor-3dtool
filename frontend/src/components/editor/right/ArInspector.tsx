import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { SceneConfig, ModelItem, ProjectItem } from '../../../types';
import { BoxIcon } from '../../icons';
import { useStore } from '../../../state/store';
import { getPublicPath } from '../../../utils/slugify';

interface ArInspectorProps {
  config: SceneConfig;
  onUpdateConfig: (updater: (prev: SceneConfig) => SceneConfig) => void;
  model?: ModelItem;
  project?: ProjectItem | null;
}

export const ArInspector: React.FC<ArInspectorProps> = ({ config, onUpdateConfig, model, project }) => {
  const { showToast, projects } = useStore();

  const projectId = model?.pid || model?.id || project?.id || (projects || [])[0]?.id || 'p1';
  const targetProject = project || (projects || []).find((p) => p.id === projectId);

  const cleanPath = targetProject?.ownerUsername && targetProject?.projectSlug
    ? getPublicPath(targetProject.ownerUsername, targetProject.projectSlug, model?.publicSlug)
    : (targetProject?.publicUrl?.startsWith('/') ? targetProject.publicUrl : `/e/${projectId}`);
  const publicUrl = targetProject?.ownerUsername && targetProject?.projectSlug
    ? `${window.location.origin}${cleanPath}`
    : targetProject?.publicUrl?.startsWith('http')
      ? targetProject.publicUrl
      : `${window.location.origin}${cleanPath}`;

  const arParam = config.activeVariant ? `?variant=${encodeURIComponent(config.activeVariant)}&mode=ar` : '?mode=ar';
  const projectArUrl = `${publicUrl}${arParam}`;

  const handleLaunchAR = () => {
    const mv: any = document.querySelector('model-viewer#mv');
    if (mv?.canActivateAR) {
      mv.activateAR();
    } else {
      showToast('AR requires a supported mobile browser (iOS / Android)');
    }
  };

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <BoxIcon size={14} />
        </div>
        <div>
          <h3>AR</h3>
          <div className="t">Delivery</div>
        </div>
      </div>

      <div className="rp-b">
        <div className="grp">
          <div className="row">
            <div>
              <div className="lbl">Placement</div>
              <div className="hint">Anchor surface</div>
            </div>
            <select
              value={config.ar.placement}
              onChange={(e) =>
                onUpdateConfig((c) => ({
                  ...c,
                  ar: { ...c.ar, placement: e.target.value as 'Floor' | 'Table' | 'Wall' },
                }))
              }
            >
              <option value="Floor">Floor</option>
              <option value="Table">Table</option>
              <option value="Wall">Wall</option>
            </select>
          </div>
        </div>

        <div className="grp">
          <div className="gh">Test on device</div>
          <div className="qr">
            <QRCodeSVG
              id="ar-inspector-qrcode"
              value={projectArUrl}
              size={96}
              style={{ width: '100%', height: '100%' }}
              level="M"
              includeMargin={false}
            />
          </div>
          <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--ink-3)', marginTop: '7px' }}>
            Scan to open AR
          </div>
          <button
            className="btn btn-blue"
            style={{ width: '100%', marginTop: '10px' }}
            onClick={handleLaunchAR}
          >
            Launch AR here
          </button>
          <div className="note y">Desktop preview is not a substitute for testing on a physical device.</div>
        </div>

        <div className="grp">
          <div className="irow">
            <span className="k">USDZ conversion</span>
            <span className="v" style={{ color: 'var(--green)' }}>
              Ready
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
