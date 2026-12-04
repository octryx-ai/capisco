import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutTemplate, PlusSquare } from 'lucide-react';
import type { StartTab } from './events';
import { useStartAccess } from './events';
import './starters.css';

/**
 * The ways to add something, as one switch at the top of "Add tile": a tile of its own (the tile editor) or a
 * template. Shown only to who may edit the page.
 */
export const StartTabs: React.FC<{ current: StartTab; onPick: (tab: StartTab) => void; page?: boolean }> = ({ current, onPick, page = false }) => {
  const { t } = useTranslation();
  const access = useStartAccess();
  if (!access.edit) return null;
  const tabs: Array<{ id: StartTab; label: string; icon: React.ReactNode }> = [
    ...(page
      ? []
      : [{ id: 'tile' as StartTab, label: t('starters.tab.tile', { defaultValue: 'Own tile' }), icon: <PlusSquare size={15} aria-hidden="true" /> }]),
    { id: 'templates', label: t('starters.tab.templates', { defaultValue: 'Templates' }), icon: <LayoutTemplate size={15} aria-hidden="true" /> }
  ];
  return (
    <div className="apb-start-tabs" role="tablist" aria-label={t('starters.tab.label', { defaultValue: 'How to start' })}>
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={current === tab.id}
          data-start-tab={tab.id}
          onClick={() => {
            if (current !== tab.id) onPick(tab.id);
          }}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
};
