import React from 'react';
import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection, ToggleField } from '../../../../components/props';
import type { ConcatenationSettings, TableRow } from '../../types';
import { copySummary } from '../contentViewTableSummaries';

interface CopySettingsSectionProps {
  row: TableRow;
  onUpdateConcatenation: (concatenation: ConcatenationSettings) => void;
}

/** A copy button for the joined value (the per-value one is under "Basic information"). */
export const CopySettingsSection: React.FC<CopySettingsSectionProps> = ({ row, onUpdateConcatenation }) => {
  const { t } = useTranslation();
  const concatenation = row.concatenation || {};
  const copy = concatenation.copy || { enabled: false };
  return (
    <PropSection id="cvt.row.copy" icon={<Copy />} title={t('copy', { defaultValue: 'Copy' })} summary={copySummary(row, t as any)}>
      <ToggleField label={t('enableCopy', { defaultValue: 'Enable copy button' })} checked={!!copy.enabled}
        onChange={() => onUpdateConcatenation({ ...concatenation, copy: { ...copy, enabled: !copy.enabled } })} />
      {copy.enabled && (
        <PropField label={t('buttonText', { defaultValue: 'Button text' })}>
          <input type="text" value={copy.buttonText || ''} placeholder={t('copyButtonDefault', { defaultValue: 'Copy' })}
            onChange={event => onUpdateConcatenation({ ...concatenation, copy: { ...copy, buttonText: event.target.value } })} />
        </PropField>
      )}
    </PropSection>
  );
};
