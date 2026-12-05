import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../../types';
import { ToggleField } from '../../props/ToggleField';
import { showSummary } from '../../../modules/widgetSummary';
import { notesShown } from '../../../viz/chartNotes';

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

/** The switch for the notes under a chart (truncation, skipped rows, hints); off moves them into the title tooltip. */
export const NotesField: React.FC<{ component: ContainerComponent; onChange: (on: boolean) => void }> = ({ component, onChange }) => {
  const { t } = useTranslation();
  return (
    <ToggleField
      label={t('props.common.showNotes', { defaultValue: 'Notes under the chart' })}
      hint={t('props.common.showNotesHint', { defaultValue: 'Truncation, skipped rows and hints as a line under the drawing. Off: shown as the tooltip of the title.' })}
      checked={notesShown(component.properties)}
      onChange={onChange}
    />
  );
};
