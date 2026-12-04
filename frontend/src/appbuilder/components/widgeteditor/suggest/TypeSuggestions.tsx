import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BuilderTypeId } from '../../chartbuilder/state';
import { typeLabels } from '../../chartbuilder/texts';
import { TYPE_ICONS } from '../../chartbuilder/panes/ChartStep';

interface Props {
  suggestions: BuilderTypeId[];
  current: BuilderTypeId;
  onPick: (type: BuilderTypeId) => void;
}

/** "Fits your fields": the displays that suit what was chosen, the first one already shown in the preview. */
export const TypeSuggestions: React.FC<Props> = ({ suggestions, current, onPick }) => {
  const { t } = useTranslation();
  const labels = typeLabels(t);
  if (suggestions.length === 0) {
    return (
      <p className="apb-cb-muted apb-we-suggest__idle">{t('tiles.suggest.idle', { defaultValue: 'Choose what to measure - fitting displays appear here.' })}</p>
    );
  }
  return (
    <div className="apb-we-suggest">
      <span className="apb-cb-lbl" id="apb-we-suggest">
        {t('tiles.suggest.title', { defaultValue: 'Fits your fields' })}
      </span>
      <div className="apb-we-types" role="group" aria-labelledby="apb-we-suggest">
        {suggestions.map(id => (
          <button key={id} type="button" aria-pressed={current === id} data-suggestion={id} onClick={() => onPick(id)}>
            {TYPE_ICONS[id]}
            <span>{labels[id]}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
