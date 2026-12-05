import { resolveI18n } from '../../utils/textResolve';
import type { ContainerComponent } from '../../types';
import type { BuilderState } from '../chartbuilder/state';
import { widgetProps } from '../chartbuilder/widgetProps';
import { StartTabs } from '../../starters/StartTabs';
import { lastAddTarget, openStarters } from '../../starters/events';
import type { TFunc } from '../../../utils/translateFunction';
import type { Mode, Tab } from './widgetEditChanges';

type WidgetEditorHeaderProps = {
  t: TFunc;
  component: ContainerComponent;
  isNew: boolean;
  mode: Mode;
  tab: Tab;
  state: BuilderState;
  queryName: string;
  sqlWidget: string;
  fieldsPatch: ReturnType<typeof widgetProps>;
  blockingTexts: string[];
  typeLabel: (type: string) => string;
  applyDisabled: boolean;
  apply: () => void;
  onClose: () => void;
};

/** The widget editor's head: title, what the tile shows, the start-from-template link and the apply/cancel buttons. */
export function WidgetEditorHeader({
  t,
  component,
  isNew,
  mode,
  tab,
  state,
  queryName,
  sqlWidget,
  fieldsPatch,
  blockingTexts,
  typeLabel,
  applyDisabled,
  apply,
  onClose
}: WidgetEditorHeaderProps) {
  return (
    <>
      <header className="apb-we__top">
        <h2 id="apb-we-title" className="apb-cb__title">
          {resolveI18n(state.title?.trim(), t) || (isNew ? t('tiles.add.title', { defaultValue: 'New tile' }) : typeLabel(component.type))}
        </h2>
        <span className="apb-cb-muted">
          {typeLabel(mode === 'fields' ? fieldsPatch.type : sqlWidget)}
          {queryName ? (
            <>
              {' '}
              · <code className="apb-we-techname">{queryName}</code>
            </>
          ) : null}
        </span>
        {/* a new tile can also start from a template or a dashboard import (starters/) */}
        {isNew && (
          <StartTabs
            current="tile"
            onPick={tab => {
              if (tab !== 'tile') {
                onClose();
                openStarters({ tab, target: lastAddTarget() });
              }
            }}
          />
        )}
        <div className="apb-cb__actions">
          <button type="button" className="apb-cb-btn" onClick={onClose}>
            {t('chartBuilder.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            type="button"
            className="apb-cb-btn apb-cb-btn--primary"
            onClick={apply}
            disabled={applyDisabled}
            title={mode === 'fields' && blockingTexts.length ? blockingTexts.join(' ') : undefined}
          >
            {isNew ? t('tiles.add.apply', { defaultValue: 'Add tile' }) : t('chartBuilder.apply', { defaultValue: 'Apply' })}
          </button>
        </div>
      </header>
    </>
  );
}
