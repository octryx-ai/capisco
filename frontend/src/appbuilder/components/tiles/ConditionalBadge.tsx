import React from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import { plainCondition } from './conditional';
import { conditionWords } from './conditionWords';
import { useShownNow } from './ConditionalSlot';
import './tiles.css';

/**
 * In the editor: a tile with a condition says so in a few calm words ("when there is data"), the expression and
 * whether the page shows it right now in the tooltip - the editor draws every tile, the viewer only those whose
 * condition holds.
 */
export const ConditionalBadge: React.FC<{ when: string }> = ({ when }) => {
  const { t } = useTranslation();
  const shown = useShownNow()(when);
  const state =
    shown === null
      ? ''
      : ` (${shown ? t('tiles.condition.shownNow', { defaultValue: 'shown now' }) : t('tiles.condition.hiddenNow', { defaultValue: 'hidden now' })})`;
  return (
    <div
      className="apb-tile-condition"
      data-shown={shown === null ? undefined : String(shown)}
      title={`${t('tiles.condition.onlyIf', { defaultValue: 'Only visible if' })} ${plainCondition(when)}${state}`}
    >
      {shown === false ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
      <span className="apb-tile-condition__label">{conditionWords(when, t as any)}</span>
    </div>
  );
};
