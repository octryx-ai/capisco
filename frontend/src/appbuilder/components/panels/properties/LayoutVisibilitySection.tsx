import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../../../types';
import { RoleGroupMultiSelect } from '../../common/RoleGroupMultiSelect';
import { PropField } from '../../props/PropField';
import { PropGroup } from '../../props/PropRow';
import { PropSection } from '../../props/PropSection';
import { SegmentedControl } from '../../props/SegmentedControl';
import { ComponentOrganisation, ComponentPlacement, ComponentVisibility } from '../LayoutVisibilityFields';
import { layoutVisibilitySummary } from './summaries';

/** Widgets that expose a dedicated hero/value Font size control in their own primary section. */
export const OWN_FONT_SIZE_WIDGETS = new Set(['bignumber', 'recordsummary', 'stat', 'heading', 'text']);
const NON_TEXT_WIDGETS = new Set(['divider', 'pagebreak', 'image', 'iframe', 'icon']);

/**
 * Everything every widget shares about where and for whom it appears:
 * placement and height, typography override (for widgets without a dedicated one),
 * the show rule and stages, roles/groups, sections & detail groups.
 */
export const LayoutVisibilitySection: React.FC<{
  component: ContainerComponent;
  parent?: Container;
  update: (updates: Partial<ContainerComponent>) => void;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
}> = ({ component, parent, update, onUpdateContainer }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const setProperty = (name: string, value: string) => update({ properties: { ...component.properties, [name]: value } });
  const showUniversalFontSize = !OWN_FONT_SIZE_WIDGETS.has(component.type) && !NON_TEXT_WIDGETS.has(component.type);
  const valueSize = props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg' || props.valueSize === 'custom'
    ? props.valueSize
    : '';
  return (
    <PropSection id="frame.layout" icon={<LayoutGrid />} title={t('properties.panel.layoutVisibility', { defaultValue: 'Layout & visibility' })}
      summary={layoutVisibilitySummary(component, parent, t)}>
      <ComponentPlacement component={component} parent={parent} update={update} onUpdateContainer={onUpdateContainer} />
      {showUniversalFontSize && (
        <PropGroup title={t('props.common.fontSize', { defaultValue: 'Font size' })}>
          <SegmentedControl label={t('props.common.fontSize', { defaultValue: 'Font size' })} value={valueSize}
            onChange={next => setProperty('valueSize', next)}
            options={[
              { value: '', label: t('props.common.auto', { defaultValue: 'Auto' }) },
              { value: 'sm', label: t('props.common.optSmall', { defaultValue: 'Small' }) },
              { value: 'md', label: t('props.common.optMedium', { defaultValue: 'Medium' }) },
              { value: 'lg', label: t('props.common.optLarge', { defaultValue: 'Large' }) },
              { value: 'custom', label: t('props.contentViewTable.custom', { defaultValue: 'Custom' }) }
            ]} />
          {valueSize === 'custom' && (
            <PropField label={t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })} unit="px">
              <input type="number" min={10} max={72} placeholder="14" value={props.fontSizePx ?? ''}
                onChange={event => setProperty('fontSizePx', event.target.value)} />
            </PropField>
          )}
        </PropGroup>
      )}
      <ComponentVisibility component={component} update={update} />
      <PropGroup title={t('properties.panel.access', { defaultValue: 'Roles & groups' })}>
        <RoleGroupMultiSelect kind="roles" label={t('visibility.visibleForRoles', { defaultValue: 'Visible for roles' })}
          value={component.properties?.visibleRoles || ''} onChange={next => setProperty('visibleRoles', next)} />
        <RoleGroupMultiSelect kind="groups" label={t('visibility.visibleForGroups', { defaultValue: 'Visible for groups' })}
          value={component.properties?.visibleGroups || ''} onChange={next => setProperty('visibleGroups', next)}
          helpText={t('visibility.help', { defaultValue: 'Hidden in the viewer for users without a matching role/group; always visible in the editor.' })} />
      </PropGroup>
      <ComponentOrganisation component={component} update={update} />
    </PropSection>
  );
};
