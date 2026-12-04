import React from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, PropRow } from '../../../../../components/props';
import type { FormattingBlockProps } from './types';

/** Colours of a badge value. */
export const BadgeFormatFields: React.FC<FormattingBlockProps> = ({ formatting, onUpdate }) => {
  const { t } = useTranslation();
  const badge = formatting.badge;
  return (
    <PropRow>
      <ColorField label={t('props.contentViewTable.backgroundColor', { defaultValue: 'Background Color' })} value={badge?.backgroundColor || ''}
        fallback="#dbe6f5" onChange={value => onUpdate({ badge: { ...badge, backgroundColor: value } })} />
      <ColorField label={t('props.contentViewTable.textColor', { defaultValue: 'Text Color' })} value={badge?.textColor || ''}
        fallback="#2f5ba8" onChange={value => onUpdate({ badge: { ...badge, textColor: value } })} />
    </PropRow>
  );
};
