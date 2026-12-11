import React from 'react';
import { formatModelSize } from '../../../utils/formatSize';
import { ModelItem, ProjectItem } from '../../../types';
import { ChartIcon, CheckCircleIcon, AlertTriangleIcon, AlertCircleIcon } from '../../icons';
import { useStore } from '../../../state/store';

interface InspectInspectorProps {
  model: ModelItem;
  project: ProjectItem;
  stats: {
    mb: number;
    tris: number;
    materials: number;
    drawCalls?: number;
  };
}

export const InspectInspector: React.FC<InspectInspectorProps> = ({
  model,
  project,
  stats,
}) => {
  const { budgets } = useStore();
  const cat = project?.cat || 'Eyewear';
  const budget = budgets[cat] || 60000;

  let triStatus: 'pass' | 'warn' | 'fail' = 'pass';
  if (stats.tris > budget * 2) triStatus = 'fail';
  else if (stats.tris > budget) triStatus = 'warn';

  let sizeStatus: 'pass' | 'warn' | 'fail' = 'pass';
  if (stats.mb > 20) sizeStatus = 'fail';
  else if (stats.mb > 8) sizeStatus = 'warn';

  const rows = [
    { title: 'Triangles', value: stats.tris.toLocaleString(), status: triStatus },
    { title: 'Budget', value: budget.toLocaleString(), status: 'pass' },
    { title: 'Materials', value: String(stats.materials), status: 'pass' },
    { title: 'File size', value: formatModelSize(stats.mb), status: sizeStatus },
  ];

  const loadSecs = stats.mb / 1.5;
  const loadBarPct = Math.min(100, (loadSecs / 8) * 100);
  const loadBarColor = loadSecs > 5 ? 'var(--red)' : loadSecs > 3 ? 'var(--yellow)' : 'var(--green)';

  const getGlyph = (status: string) => {
    if (status === 'pass') return <CheckCircleIcon size={14} className="gl pass" />;
    if (status === 'warn') return <AlertTriangleIcon size={14} className="gl warn" />;
    return <AlertCircleIcon size={14} className="gl fail" />;
  };

  return (
    <div>
      <div className="rp-h">
        <div className="ic">
          <ChartIcon size={14} />
        </div>
        <div>
          <h3>Inspect</h3>
          <div className="t">Asset readout</div>
        </div>
      </div>

      <div className="rp-b">
        <div className="grp">
          <div className="gh">Geometry</div>
          <div>
            {rows.map((r, i) => (
              <div key={i} className="irow">
                {getGlyph(r.status)}
                <span className="k">{r.title}</span>
                <span className="v">{r.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grp">
          <div className="gh">Delivery</div>
          <div className="irow">
            <span className="k">Load time, 4G</span>
            <span className="v">{loadSecs.toFixed(1)} s</span>
          </div>
          <div className="bar">
            <i style={{ width: `${loadBarPct}%`, background: loadBarColor }} />
          </div>

          <div className="irow" style={{ marginTop: '8px' }}>
            <span className="k">Draw calls</span>
            <span className="v">{stats.drawCalls ?? '—'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
