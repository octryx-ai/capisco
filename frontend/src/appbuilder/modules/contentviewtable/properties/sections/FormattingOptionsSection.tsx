import React from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropGroup, PropSection } from '../../../../components/props';
import type { TableRow, ValueType } from '../../types';
import { formattingSummary } from '../contentViewTableSummaries';
import { valueTypeLabel } from '../valueTypes';
import { BadgeFormatFields } from './formatting/BadgeFormatFields';
import { DateFormatFields } from './formatting/DateFormatFields';
import { GeneralFormatFields } from './formatting/GeneralFormatFields';
import { LinkFormatFields } from './formatting/LinkFormatFields';
import { NumberFormatFields } from './formatting/NumberFormatFields';
import { ProgressFormatFields } from './formatting/ProgressFormatFields';

interface FormattingOptionsSectionProps {
  row: TableRow;
  onUpdateRow: (updates: Partial<TableRow>) => void;
  /** Kept for callers of the old signature; the type names come from valueTypes. */
  getValueTypes?: () => { value: ValueType, label: string }[];
}

/**
 * How the row's value is shown: the settings of its type (number, badge,
 * progress, link, date) and the general text style. Progress settings are also
 * written to the first variable, which is what the renderer reads.
 */
export const FormattingOptionsSection: React.FC<FormattingOptionsSectionProps> = ({ row, onUpdateRow }) => {
  const { t } = useTranslation();
  const currentType = row.variables && row.variables.length > 0 ? row.variables[0].valueType : 'text';
  const formatting = row.formatting || {};

  const handleUpdateFormatting = (updates: any) => {
    const updatedFormatting = { ...row.formatting, ...updates };
    onUpdateRow({ formatting: updatedFormatting, ...(updates.progress && {
      variables: row.variables.map((variable, index) => index === 0 ? {
        ...variable, formatting: { ...variable.formatting,
          progress: { ...variable.formatting?.progress, ...updates.progress } }
      } : variable)
    }) });
  };
  const block = { formatting, onUpdate: handleUpdateFormatting };
  const typeBlock = currentType === 'number' ? <NumberFormatFields {...block} />
    : currentType === 'badge' ? <BadgeFormatFields {...block} />
      : currentType === 'progress' ? <ProgressFormatFields {...block} />
        : currentType === 'link' ? <LinkFormatFields {...block} />
          : currentType === 'date' || currentType === 'datetime' ? <DateFormatFields {...block} withTime={currentType === 'datetime'} />
            : null;

  return (
    <PropSection id="cvt.row.formatting" icon={<Palette />} title={t('formatting', { defaultValue: 'Formatting' })}
      summary={formattingSummary(row, t as any)}>
      {typeBlock && (
        <PropGroup title={`${t('formattingOptions', { defaultValue: 'Formatting for' })} ${valueTypeLabel(currentType, t as any)}`}>
          {typeBlock}
        </PropGroup>
      )}
      <GeneralFormatFields {...block} />
    </PropSection>
  );
};
