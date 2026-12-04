import React from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Layers, ListTree, PanelRight, Settings } from 'lucide-react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';

/** The 42px left activity rail that switches the left dock panel and toggles the inspector. */
export const ActivityRail: React.FC = () => {
  const { t } = useTranslation();
  const { containerCount, showLeftPanel, leftTab, setLeftTab, showRightPanel, toggleRightPanel } = useAppBuilderStore(
    (state) => ({
      containerCount: state.containers.length,
      showLeftPanel: state.showLeftPanel,
      leftTab: state.leftTab,
      setLeftTab: state.setLeftTab,
      showRightPanel: state.showRightPanel,
      toggleRightPanel: state.toggleRightPanel,
    }),
    shallow
  );
  const queryCount = useAppBuilderStore((state: any) => Object.keys(state.pageQueries ?? {}).length);

  return (
    <aside className="ab-activity-rail" aria-label={t('editor.activityRail', { defaultValue: 'Studio panels' })}>
      <button
        type="button"
        className="ab-activity-btn"
        data-active={(showLeftPanel && leftTab === 'outline') || undefined}
        onClick={() => setLeftTab('outline')}
        title={t('editor.outlineTitle', { defaultValue: 'Outline' })}
        aria-label={t('editor.outlineTitle', { defaultValue: 'Outline' })}
      >
        <ListTree size={16} />
        {containerCount > 0 && <span className="ab-activity-count">{containerCount}</span>}
      </button>

      <button
        type="button"
        className="ab-activity-btn"
        data-active={(showLeftPanel && leftTab === 'components') || undefined}
        onClick={() => setLeftTab('components')}
        title={t('editor.tabComponents', { defaultValue: 'Components' })}
        aria-label={t('editor.tabComponents', { defaultValue: 'Components' })}
      >
        <Layers size={16} />
      </button>

      <button
        type="button"
        className="ab-activity-btn"
        data-active={(showLeftPanel && leftTab === 'data') || undefined}
        onClick={() => setLeftTab('data')}
        title={t('editor.dataExplorerTitle', { defaultValue: 'Data & Queries' })}
        aria-label={t('editor.dataExplorerTitle', { defaultValue: 'Data & Queries' })}
      >
        <Database size={16} />
        {queryCount > 0 && (
          <span className="ab-activity-count">{queryCount}</span>
        )}
      </button>

      <button
        type="button"
        className="ab-activity-btn"
        data-active={(showLeftPanel && leftTab === 'settings') || undefined}
        onClick={() => setLeftTab('settings')}
        title={t('editor.tabPageSettings', { defaultValue: 'Page settings' })}
        aria-label={t('editor.tabPageSettings', { defaultValue: 'Page settings' })}
      >
        <Settings size={16} />
      </button>

      <div className="ab-activity-spacer" />

      <button
        type="button"
        className="ab-activity-btn"
        data-active={showRightPanel || undefined}
        onClick={() => toggleRightPanel()}
        title={t('editor.toggleInspector', { defaultValue: 'Toggle Inspector' })}
        aria-label={t('editor.toggleInspector', { defaultValue: 'Toggle Inspector' })}
      >
        <PanelRight size={16} />
      </button>
    </aside>
  );
};
