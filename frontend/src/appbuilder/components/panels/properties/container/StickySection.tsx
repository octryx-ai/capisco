import React from 'react';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, SegmentedControl, ToggleField } from '../../../props';
import type { ContainerSectionProps } from './containerTypes';
import { numberOrUndefined } from './containerTypes';

/** Stays in view while the page scrolls: the whole container (top/bottom), and for regions the context column. */
export const StickySection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const edge = container.sticky === 'top' || container.sticky === 'bottom' ? container.sticky : 'none';
  const regions = (container.layoutType || 'absolute-grid') === 'columns' && container.columnFlow === 'regions';
  const summary =
    [
      edge === 'top'
        ? t('props.container.stickyTop', { defaultValue: 'Top' })
        : edge === 'bottom'
          ? t('props.container.stickyBottom', { defaultValue: 'Bottom' })
          : '',
      edge !== 'none' && container.stickyOffset ? `+${container.stickyOffset} px` : '',
      edge === 'top' && container.collapseOnScroll ? t('props.container.summaryCompact', { defaultValue: 'compact while scrolling' }) : '',
      regions && container.stickyContext ? t('props.container.summaryStickyContext', { defaultValue: 'context column' }) : ''
    ]
      .filter(Boolean)
      .join(' · ') || t('props.container.stickyNone', { defaultValue: 'Scrolls with the page' });
  return (
    <PropSection id="container.sticky" icon={<Pin />} title={t('props.container.sectionSticky', { defaultValue: 'Sticky' })} summary={summary}>
      <SegmentedControl
        label={t('props.container.stickyEdge', { defaultValue: 'Container stays in view' })}
        value={edge}
        hint={t('props.container.stickyHint', { defaultValue: 'Several sticky containers and tab bars stack: each one starts where the previous one ends.' })}
        onChange={value => update({ sticky: value === 'none' ? undefined : value })}
        options={[
          { value: 'none', label: t('props.container.stickyOff', { defaultValue: 'No' }) },
          { value: 'top', label: t('props.container.stickyTop', { defaultValue: 'Top' }) },
          { value: 'bottom', label: t('props.container.stickyBottom', { defaultValue: 'Bottom' }) }
        ]}
      />
      {edge !== 'none' && (
        <PropRow>
          <PropField label={t('props.container.stickyOffset', { defaultValue: 'Gap before it' })} unit="px">
            <input
              type="number"
              min={0}
              max={400}
              value={container.stickyOffset ?? ''}
              placeholder="0"
              onChange={event => update({ stickyOffset: numberOrUndefined(event.target.value) })}
            />
          </PropField>
          <PropField label={t('props.container.stickyZ', { defaultValue: 'Stacking order' })}>
            <input
              type="number"
              min={1}
              max={1000}
              value={container.stickyZ ?? ''}
              placeholder="30"
              onChange={event => update({ stickyZ: numberOrUndefined(event.target.value) })}
            />
          </PropField>
        </PropRow>
      )}
      {edge === 'top' && (
        <ToggleField
          label={t('props.container.collapseOnScroll', { defaultValue: 'Compact while scrolling' })}
          hint={t('props.container.collapseOnScrollHint', {
            defaultValue:
              'Past the threshold the container tightens: widgets set to "Hidden when compact" disappear, widgets set to "Only when compact" appear (Sections & detail groups of the widget). A small button opens it again.'
          })}
          checked={container.collapseOnScroll === true}
          onChange={checked => update({ collapseOnScroll: checked || undefined })}
        />
      )}
      {edge === 'top' && container.collapseOnScroll && (
        <PropField label={t('props.container.collapseThreshold', { defaultValue: 'Compact after scrolling' })} unit="px">
          <input
            type="number"
            min={8}
            max={2000}
            value={container.collapseThreshold ?? ''}
            placeholder="120"
            onChange={event => update({ collapseThreshold: numberOrUndefined(event.target.value) })}
          />
        </PropField>
      )}
      {regions && (
        <ToggleField
          label={t('props.container.stickyContext', { defaultValue: 'Context column stays in view while the content scrolls' })}
          checked={container.stickyContext === true}
          onChange={checked => update({ stickyContext: checked || undefined })}
        />
      )}
    </PropSection>
  );
};
