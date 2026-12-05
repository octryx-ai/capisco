import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../../types';
import { ToggleField } from '../../props/ToggleField';
import { showSummary } from '../../../modules/widgetSummary';

/** The switch under the title for widgets with an automatic summary line (counts, totals, field names). */
export const SummaryField: React.FC<{ component: ContainerComponent; onChange: (on: boolean) => void }> = ({ component, onChange }) => {
  const { t } = useTranslation();
  return (
    <ToggleField
      label={t('props.common.showSummary', { defaultValue: 'Summary line under the title' })}
      hint={t('props.common.showSummaryHint', { defaultValue: 'Counts and totals as a second line. Off: shown as the tooltip of the title.' })}
      checked={showSummary(component.properties)}
      onChange={onChange}
    />
  );
};
