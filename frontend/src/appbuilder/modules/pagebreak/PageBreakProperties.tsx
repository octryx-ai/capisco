import React from 'react';
import { useTranslation } from 'react-i18next';
import { SeparatorHorizontal } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { PropSection, PropTitleSlot } from '../../components/props';

export const PageBreakProperties: React.FC<ComponentPropertiesProps> = () => {
  const { t } = useTranslation();
  return (
    <PropSection id="pagebreak.info" defaultOpen icon={<SeparatorHorizontal />} title={t('widget.pagebreak.label', { defaultValue: 'Page break' })}>
      <p className="apb-prop-note">{t('widget.pagebreak.hint', { defaultValue: 'In print and in reports, everything after this starts on a new page.' })}</p>
      <PropTitleSlot />
    </PropSection>
  );
};
