import React from 'react';
import { Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection } from '../../../../components/props';
import type { ConcatenationSettings, TableRow } from '../../types';
import { concatenationSummary } from '../contentViewTableSummaries';

interface ConcatenationSettingsSectionProps {
  row: TableRow;
  onUpdateConcatenation: (concatenation: ConcatenationSettings) => void;
}

/** How several values of a row are joined, and what goes before and after them. */
export const ConcatenationSettingsSection: React.FC<ConcatenationSettingsSectionProps> = ({ row, onUpdateConcatenation }) => {
  const { t } = useTranslation();
  const concatenation = row.concatenation || {};
  return (
    <PropSection id="cvt.row.concatenation" icon={<Link2 />} title={t('concatenation', { defaultValue: 'Concatenation' })}
      summary={concatenationSummary(row, t as any)}>
      <PropRow>
        <PropField label={t('prefix', { defaultValue: 'Prefix' })}>
          <input type="text" value={concatenation.prefix || ''} placeholder={t('prefixPlaceholder', { defaultValue: 'e.g. EUR ' })}
            onChange={event => onUpdateConcatenation({ ...concatenation, prefix: event.target.value })} />
        </PropField>
        <PropField label={t('suffix', { defaultValue: 'Suffix' })}>
          <input type="text" value={concatenation.suffix || ''} placeholder={t('suffixPlaceholder', { defaultValue: 'Suffix' })}
            onChange={event => onUpdateConcatenation({ ...concatenation, suffix: event.target.value })} />
        </PropField>
      </PropRow>
      <PropField label={t('separator', { defaultValue: 'Separator' })}
        hint={t('props.contentViewTable.separatorHint', { defaultValue: 'Placed between the values when the row shows more than one.' })}>
        <input type="text" className="apb-prop-mono" value={concatenation.separator || ' '}
          placeholder={t('separatorPlaceholder', { defaultValue: 'e.g. comma or space' })}
          onChange={event => onUpdateConcatenation({ ...concatenation, separator: event.target.value })} />
      </PropField>
    </PropSection>
  );
};
