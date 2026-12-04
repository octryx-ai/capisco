import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConcatenationSettings, RowVariable, TableRow } from '../../types';
import { ModalLayer } from '../components/ModalLayer';
import { BasicInformationSection } from '../sections/BasicInformationSection';
import { VariableConfigurationSection } from '../sections/VariableConfigurationSection';
import { ConcatenationSettingsSection } from '../sections/ConcatenationSettingsSection';
import { LinkSettingsSection } from '../sections/LinkSettingsSection';
import { CopySettingsSection } from '../sections/CopySettingsSection';
import { FormattingOptionsSection } from '../sections/FormattingOptionsSection';

interface RowConfigurationModalProps {
  row: TableRow;
  // Number of configured label/value column pairs (for the column assignment)
  columnCount?: number;
  /** Field names of the selected record, offered when choosing a variable. */
  availableVariables: string[];
  onClose: () => void;
  onUpdateRow: (updates: Partial<TableRow>) => void;
}

/**
 * One row of the table, edited as a draft: cards for the basics, the values,
 * how they are joined, linked, copied and formatted. Nothing is written until
 * "Save changes"; the draft starts from the stored row, so keys this dialog
 * does not know stay as they are.
 */
export const RowConfigurationModal: React.FC<RowConfigurationModalProps> = ({ row, columnCount = 1, availableVariables, onClose, onUpdateRow }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<TableRow>(row);
  const update = (updates: Partial<TableRow>) => setDraft(current => ({ ...current, ...updates }));
  const updateVariables = (variables: RowVariable[]) => update({ variables });
  const updateConcatenation = (concatenation: ConcatenationSettings) => update({ concatenation });
  const save = () => { onUpdateRow(draft); onClose(); };

  return (
    <ModalLayer onClose={onClose}
      title={`${t('rowConfiguration', { defaultValue: 'Row configuration' })}: ${draft.label}`}
      footer={<>
        <button type="button" className="apb-prop-button" onClick={onClose}>{t('cancel', { defaultValue: 'Cancel' })}</button>
        <button type="button" className="apb-prop-button apb-prop-button--primary" onClick={save}>{t('saveChanges', { defaultValue: 'Save changes' })}</button>
      </>}>
      <BasicInformationSection row={draft} columnCount={columnCount} onUpdateRow={update} />
      <VariableConfigurationSection row={draft} availableVariables={availableVariables} onUpdateVariables={updateVariables} />
      <ConcatenationSettingsSection row={draft} onUpdateConcatenation={updateConcatenation} />
      <LinkSettingsSection row={draft} onUpdateConcatenation={updateConcatenation} />
      <CopySettingsSection row={draft} onUpdateConcatenation={updateConcatenation} />
      <FormattingOptionsSection row={draft} onUpdateRow={update} />
    </ModalLayer>
  );
};
