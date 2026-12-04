import React from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, PropRow } from '../../../../components/props';
import type { ButtonStyleConfig } from '../../types';

/** The four colours of the "custom" variant, two by two. */
export const CustomColours: React.FC<{
  style: ButtonStyleConfig;
  setStyle: (changes: Partial<ButtonStyleConfig>) => void;
}> = ({ style, setStyle }) => {
  const { t } = useTranslation();
  return <>
    <PropRow cols={2}>
      <ColorField label={t('props.common.backgroundColor', { defaultValue: 'Background colour' })}
        value={style.backgroundColor || ''} fallback="#2f5ba8" onChange={backgroundColor => setStyle({ backgroundColor })} />
      <ColorField label={t('props.button.hoverColor', { defaultValue: 'Hover colour' })}
        value={style.hoverBackgroundColor || ''} fallback={style.backgroundColor || '#26497f'}
        onChange={hoverBackgroundColor => setStyle({ hoverBackgroundColor })} />
    </PropRow>
    <PropRow cols={2}>
      <ColorField label={t('props.common.textColor', { defaultValue: 'Text colour' })}
        value={style.textColor || ''} fallback="#ffffff" onChange={textColor => setStyle({ textColor })} />
      <ColorField label={t('props.button.borderColor', { defaultValue: 'Border colour' })}
        value={style.borderColor || ''} fallback={style.backgroundColor || '#2f5ba8'}
        onChange={borderColor => setStyle({ borderColor })} />
    </PropRow>
  </>;
};
