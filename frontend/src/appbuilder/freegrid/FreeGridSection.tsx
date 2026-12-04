import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, ToggleField } from '../components/props';
import type { ContainerSectionProps } from '../components/panels/properties/container/containerTypes';
import { DEFAULT_GAP, fillsUp, freeGridOf } from './model';

/**
 * The free grid's settings in the section's properties: whether tiles rise into free space, the gap, the title and
 * whether it starts folded. Placement itself happens on the page (drag, corner, arrow keys).
 */
export const FreeGridSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const grid = freeGridOf(container);
  const fill = fillsUp(container);
  const summary = [t('freeGrid.summaryColumns', { defaultValue: '{{count}} columns', count: grid.columns }),
    fill ? t('freeGrid.fillUpShort', { defaultValue: 'no gaps' }) : ''].filter(Boolean).join(' · ');
  return (
    <PropSection id="container.freeGrid" defaultOpen icon={<LayoutGrid />} title={t('freeGrid.layoutName', { defaultValue: 'Free grid' })} summary={summary}>
      <PropField label={t('freeGrid.titleLabel', { defaultValue: 'Section title' })}
        hint={t('freeGrid.titleHint', { defaultValue: 'With a title the section can be folded; each viewer\'s choice is kept in their browser.' })}>
        <input type="text" value={container.sectionTitle || ''} onChange={event => update({ sectionTitle: event.target.value || undefined })} />
      </PropField>
      <ToggleField label={t('freeGrid.startCollapsed', { defaultValue: 'Starts folded for readers' })} checked={!!container.sectionCollapsed}
        disabled={!String(container.sectionTitle || '').trim()} onChange={checked => update({ sectionCollapsed: checked || undefined })} />
      <ToggleField label={t('freeGrid.fillUp', { defaultValue: 'Tiles move up into free space' })} checked={fill}
        hint={t('freeGrid.fillUpHint', { defaultValue: 'On: no gaps stay between tiles. Off: tiles stay exactly where they were put.' })}
        onChange={checked => update({ autoCompact: checked ? 'vertical' : undefined })} />
      <PropRow>
        <PropField label={t('props.container.gap', { defaultValue: 'Gap' })} unit="px">
          <input type="number" min={0} max={48} value={grid.gap}
            onChange={event => {
              const gap = Math.min(48, Math.max(0, parseInt(event.target.value, 10) || 0));
              const { gap: _old, ...rest } = container.freeGrid || {};
              update({ freeGrid: gap === DEFAULT_GAP ? rest : { ...rest, gap } });
            }} />
        </PropField>
      </PropRow>
    </PropSection>
  );
};
