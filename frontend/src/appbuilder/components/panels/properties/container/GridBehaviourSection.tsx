import React from 'react';
import { Magnet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection, SegmentedControl, ToggleField } from '../../../props';
import { autoCompactOf, dockingEnabledOf, dockingThresholdOf, snapSizeOf } from '../../../../utils/containerDefaults';
import type { ContainerSectionProps } from './containerTypes';

/** Free grid only: snap size, automatic arrangement and docking while dragging. */
export const GridBehaviourSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const docking = dockingEnabledOf(container);
  const arrange = autoCompactOf(container);
  const arrangeLabel = {
    off: t('properties.autoArrangeOff', { defaultValue: 'Off' }),
    vertical: t('properties.autoArrangeVertical', { defaultValue: 'Fill vertically' }),
    horizontal: t('properties.autoArrangeHorizontal', { defaultValue: 'Fill horizontally' })
  };
  const summary = [
    `${snapSizeOf(container)} px`,
    arrangeLabel[arrange],
    docking ? t('props.container.summaryDocking', { defaultValue: 'docks at {{px}} px', px: dockingThresholdOf(container) }) : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PropSection id="container.grid" icon={<Magnet />} title={t('props.container.sectionGrid', { defaultValue: 'Grid & snapping' })} summary={summary}>
      <PropField
        label={t('props.container.snapSize', { defaultValue: 'Grid/snap size' })}
        hint={t('properties.gridSizeHint', {
          defaultValue: 'Smaller values give maximum freedom (1px). Larger values help with alignment by rounding sizes and positions to this grid.'
        })}
      >
        <select value={snapSizeOf(container)} onChange={event => update({ snapSize: Math.max(1, parseInt(event.target.value, 10) || 1) })}>
          {[1, 2, 4, 8, 12, 16, 24, 32, 48].map(option => (
            <option key={option} value={option}>
              {option}px
            </option>
          ))}
        </select>
      </PropField>
      <SegmentedControl
        label={t('properties.autoArrange', { defaultValue: 'Automatic arrangement' })}
        value={arrange}
        onChange={autoCompact => update({ autoCompact })}
        options={[
          { value: 'off' as const, label: arrangeLabel.off },
          { value: 'vertical' as const, label: arrangeLabel.vertical },
          { value: 'horizontal' as const, label: arrangeLabel.horizontal }
        ]}
        hint={t('properties.gridModeHint', {
          defaultValue: 'In vertical/horizontal mode the grid pushes elements together automatically. Choose "Off" for entirely free placement.'
        })}
      />
      <ToggleField
        label={t('properties.snapOnDrag', { defaultValue: 'Snap while dragging' })}
        checked={docking}
        hint={t('properties.snapHint', { defaultValue: 'Align components to their neighbours and to the container edge' })}
        onChange={checked => update({ dockingEnabled: checked })}
      />
      <PropField
        label={t('props.container.snapThreshold', { defaultValue: 'Snap threshold' })}
        unit="px"
        hint={t('properties.snapDistanceHint', {
          defaultValue: 'With small values components only dock at very close distance. Larger values allow more generous snapping.'
        })}
      >
        <input
          type="number"
          min={0}
          max={200}
          value={dockingThresholdOf(container)}
          disabled={!docking}
          onChange={event => update({ dockingThreshold: Math.max(0, parseInt(event.target.value, 10) || 0) })}
        />
      </PropField>
    </PropSection>
  );
};
