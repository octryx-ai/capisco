import React from 'react';
import { Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ColorField, IconField, PropField, PropSection, PropTitleSlot, ToggleField, translationHint } from '../../../../components/props';
import { titleSummary } from '../contentViewTableSummaries';
import type { StyleSectionProps } from './types';

/** The title bar above the table: text, visibility, icon - plus the frame's internal title. */
export const TitleSection: React.FC<StyleSectionProps> = ({ style, onUpdateStyle }) => {
  const { t } = useTranslation();
  const tr = t as any;
  return (
    <PropSection id="cvt.title" defaultOpen icon={<Type />} title={t('props.panel.titleSection', { defaultValue: 'Title' })}
      summary={titleSummary(style, tr)}>
      <PropField label={t('props.contentViewTable.tableTitle', { defaultValue: 'Table Title' })} hint={translationHint(style.tableTitle, tr) || undefined}>
        <input type="text" value={style.tableTitle || ''}
          placeholder={t('props.contentViewTable.enterTableTitleOptional', { defaultValue: 'Enter table title (optional)' })}
          onChange={event => onUpdateStyle({ ...style, tableTitle: event.target.value })} />
      </PropField>
      <ToggleField label={t('props.contentViewTable.showTableTitleAboveTable', { defaultValue: 'Show table title above table' })}
        checked={style.showTitle !== false} onChange={checked => onUpdateStyle({ ...style, showTitle: checked })} />
      <IconField label={t('props.contentViewTable.titleIcon', { defaultValue: 'Title icon' })} value={style.titleIcon || ''}
          onChange={name => onUpdateStyle({ ...style, titleIcon: name || undefined })} />
        <ColorField label={t('props.contentViewTable.titleIconColour', { defaultValue: 'Icon colour' })} value={style.titleIconColor || ''}
          fallback="#4a5058" onChange={color => onUpdateStyle({ ...style, titleIconColor: color })} />
      <PropTitleSlot />
    </PropSection>
  );
};
