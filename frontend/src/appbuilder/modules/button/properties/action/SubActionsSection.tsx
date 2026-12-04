import React from 'react';
import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropSection, SegmentedControl } from '../../../../components/props';
import type { ButtonConfigApi } from '../useButtonConfig';
import type { WorkflowOption } from '../useWorkflowOptions';
import { SubActionCard } from './SubActionCard';

/** The dropdown: how it opens and its additional actions. */
export const SubActionsSection: React.FC<{ api: ButtonConfigApi; workflows: WorkflowOption[] }> = ({ api, workflows }) => {
  const { t } = useTranslation();
  const subActions = api.config.subActions || [];
  const summary = subActions.length
    ? t('props.button.summarySubActions', { defaultValue: '{{count}} entries', count: subActions.length })
    : t('props.panel.none', { defaultValue: 'None' });

  return (
    <PropSection id="button.subActions" icon={<ListPlus />} title={t('props.button.subActions', { defaultValue: 'Sub-actions' })} summary={summary}>
      <SegmentedControl layout="stacked" label={t('props.button.dropdownBehavior', { defaultValue: 'Dropdown behaviour' })}
        value={api.config.dropdownBehavior ?? ''} onChange={value => { if (value) api.setDropdownBehavior(value); }}
        options={[
          { value: 'menu' as const, label: t('props.button.dropdownMenuOnly', { defaultValue: 'A click opens the menu (no immediate workflow)' }) },
          { value: 'split' as const, label: t('props.button.dropdownSplit', { defaultValue: 'Run the main button, the arrow opens the menu' }) }
        ]} />
      <p className="apb-prop-note">{t('props.button.subActionsHint', { defaultValue: 'Define additional actions in the dropdown.' })}</p>
      {subActions.length === 0 && <p className="apb-prop-note">{t('props.button.noSubActions', { defaultValue: 'No sub-actions defined.' })}</p>}
      {subActions.map(action => (
        <SubActionCard key={action.id} action={action} workflows={workflows}
          onChange={changes => api.setSubAction(action.id, changes)} onRemove={() => api.removeSubAction(action.id)} />
      ))}
      <div>
        <button type="button" className="apb-prop-button" onClick={() => api.addSubAction(t('props.button.newAction', { defaultValue: 'New action' }))}>
          {t('props.button.addSubAction', { defaultValue: 'Add a sub-button' })}
        </button>
      </div>
    </PropSection>
  );
};
