import React from 'react';
import { useStore } from '../../state/store';

export const SettingsView: React.FC = () => {
  const { showToast } = useStore();

  const settingsCards = [
    { title: 'Plan and billing', desc: 'Studio · renews 1 Sep 2026' },
    { title: 'Spec rule set', desc: 'Category budgets and validation rules' },
    { title: 'Embed domains', desc: '2 domains allowed' },
    { title: 'Brand', desc: 'Logo and viewer watermark' },
    { title: 'API keys', desc: 'No keys issued' },
    { title: 'Danger zone', desc: 'Delete workspace' },
  ];

  return (
    <div>
      <div className="phead">
        <div>
          <h1>Settings</h1>
          <div className="sub">Workspace-level configuration.</div>
        </div>
      </div>

      <div className="grid g3">
        {settingsCards.map((card, idx) => (
          <div
            key={idx}
            className="folder"
            style={{ padding: '16px', cursor: 'pointer' }}
            onClick={() => showToast(`Opened ${card.title}`)}
          >
            <h3>{card.title}</h3>
            <div className="d">{card.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
