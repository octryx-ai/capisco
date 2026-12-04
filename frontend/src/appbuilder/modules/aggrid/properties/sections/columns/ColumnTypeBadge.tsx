import React from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, CheckSquare, Clock, Hash, Type } from 'lucide-react';

const ICONS: Record<string, React.ReactNode> = {
  number: <Hash />, currency: <Hash />, percent: <Hash />,
  date: <Calendar />, datetime: <Clock />, timestamp: <Clock />,
  boolean: <CheckSquare />
};

/** The column's data type as a small pill: icon plus a short word ("Number", "Date"). */
export const ColumnTypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const { t } = useTranslation();
  const labels: Record<string, string> = {
    number: t('props.common.typeNumber', { defaultValue: 'Number' }),
    currency: t('props.common.typeCurrency', { defaultValue: 'Currency' }),
    percent: t('props.common.typePercent', { defaultValue: 'Percent' }),
    date: t('props.common.typeDate', { defaultValue: 'Date' }),
    datetime: t('props.common.typeDateTime', { defaultValue: 'Date & time' }),
    timestamp: t('props.common.typeTimestamp', { defaultValue: 'Timestamp' }),
    boolean: t('props.aggrid.typeBooleanShort', { defaultValue: 'Yes/no' })
  };
  return (
    <span className="apb-grid-col__type" title={labels[type] || t('props.common.typeText', { defaultValue: 'Text' })}>
      {ICONS[type] || <Type />}
      <span>{labels[type] || t('props.common.typeText', { defaultValue: 'Text' })}</span>
    </span>
  );
};
