import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, ToggleField } from '../../../../../components/props';
import type { FormattingBlockProps } from './types';

/** Text and icon of a link value. */
export const LinkFormatFields: React.FC<FormattingBlockProps> = ({ formatting, onUpdate }) => {
  const { t } = useTranslation();
  const link = formatting.link;
  return (
    <>
      <PropField
        label={t('props.contentViewTable.displayTextOptional', { defaultValue: 'Display Text (Optional)' })}
        hint={t('props.contentViewTable.ifLeftEmptyTheUrlItself', { defaultValue: 'If left empty, the URL itself will be displayed' })}
      >
        <input
          type="text"
          value={link?.text || ''}
          placeholder={t('props.contentViewTable.leaveEmptyToDisplayUrl', { defaultValue: 'Leave empty to display URL' })}
          onChange={event => onUpdate({ link: { ...link, text: event.target.value } })}
        />
      </PropField>
      <ToggleField
        label={t('props.contentViewTable.showExternalLinkIcon', { defaultValue: 'Show external link icon' })}
        checked={link?.icon !== false}
        onChange={checked => onUpdate({ link: { ...link, icon: checked } })}
      />
    </>
  );
};
