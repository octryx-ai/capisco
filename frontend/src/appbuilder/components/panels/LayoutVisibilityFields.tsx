import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../types';
import { BindingInput } from '../common/BindingInput';
import { PlacementField } from '../props/placement/PlacementField';
import { PropField } from '../props/PropField';
import { PropGroup } from '../props/PropRow';
import { PropSection } from '../props/PropSection';
import { ToggleField } from '../props/ToggleField';
import { SegmentedControl } from '../props/SegmentedControl';

export const SELECTION_VISIBLE_WHEN = '{{selection && Object.keys(selection).length > 0}}';
type Update = (updates: Partial<ContainerComponent>) => void;

/** "Position & size" of a widget in its parent (see props/placement). */
export const ComponentPlacement = PlacementField;

export type VisibilityMode = 'always' | 'selection' | 'advanced';

export const visibilityModeOf = (when: string): VisibilityMode => (!when.trim() ? 'always' : when === SELECTION_VISIBLE_WHEN ? 'selection' : 'advanced');

export function ComponentVisibility({ component, update }: { component: ContainerComponent; update: Update }) {
  const { t } = useTranslation();
  const when = String(component.properties?.visibleWhen ?? '');
  const [chosen, setChosen] = useState<{ id: string; when: string; mode: string }>();
  const mode = chosen?.id === component.id && chosen.when === when ? chosen.mode : visibilityModeOf(when);
  const change = (next: string, nextMode: string) => {
    setChosen({ id: component.id, when: next, mode: nextMode });
    update({ properties: { ...component.properties, visibleWhen: next || undefined } });
  };
  return (
    <PropGroup title={t('properties.shared.visibility', { defaultValue: 'Widget visibility' })}>
      <PropField label={t('properties.shared.show', { defaultValue: 'Show widget' })}>
        <select
          value={mode}
          onChange={event => {
            const next = event.target.value;
            if (next === 'advanced') setChosen({ id: component.id, when, mode: next });
            else change(next === 'selection' ? SELECTION_VISIBLE_WHEN : '', next);
          }}
        >
          <option value="always">{t('properties.shared.always', { defaultValue: 'Always' })}</option>
          <option value="selection">{t('properties.shared.whenSelection', { defaultValue: 'When a record is selected' })}</option>
          <option value="advanced">{t('properties.shared.advanced', { defaultValue: 'Advanced condition' })}</option>
        </select>
      </PropField>
      {mode === 'advanced' && (
        <PropField label={t('properties.shared.condition', { defaultValue: 'Visibility condition' })}>
          <BindingInput
            value={when}
            onChange={next => change(next, 'advanced')}
            multiline
            rows={3}
            placeholder="{{selection && Object.keys(selection).length > 0}}"
          />
        </PropField>
      )}
      {/* Stages (APP_STAGE): elsewhere the server does not deliver the widget, nor run its queries.
        appStages, not stages: the funnel's own stages property holds its steps */}
      <PropField
        label={t('properties.shared.stages', { defaultValue: 'Stages' })}
        hint={t('properties.shared.stagesHelp', {
          defaultValue: 'Only on these installations (comma-separated, e.g. non-prod); elsewhere the widget does not exist. Empty = everywhere.'
        })}
      >
        <input
          value={String(component.properties?.appStages ?? '')}
          placeholder="non-prod"
          onChange={event => update({ properties: { ...component.properties, appStages: event.target.value.trim() ? event.target.value : undefined } })}
        />
      </PropField>
    </PropGroup>
  );
}

const DISCLOSURE_ICONS = ['file', 'card', 'user', 'pin', 'store', 'shield', 'chart'];

export function ComponentOrganisation({ component, update }: { component: ContainerComponent; update: Update }) {
  const { t } = useTranslation();
  const props = component.properties || {};
  const property = (name: string, value: unknown) => update({ properties: { ...props, [name]: value } });
  const compactMode = props.hideWhenCompact ? 'hide' : props.showWhenCompact ? 'only' : 'always';
  const summary = [
    props.sectionTab,
    props.collapsible === true ? props.disclosureTitle || props.disclosureGroup || '✓' : '',
    compactMode === 'hide'
      ? t('properties.shared.compactHideShort', { defaultValue: 'hidden when compact' })
      : compactMode === 'only'
        ? t('properties.shared.compactOnlyShort', { defaultValue: 'compact only' })
        : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <PropSection
      id="frame.organisation"
      variant="nested"
      summary={summary}
      title={t('properties.shared.organisation', { defaultValue: 'Sections & detail groups' })}
    >
      <PropField label={t('workbench.sectionTab', { defaultValue: 'Section ID (empty: always visible)' })}>
        <input value={props.sectionTab || ''} onChange={event => property('sectionTab', event.target.value)} />
      </PropField>
      <PropField label={t('workbench.disclosureGroup', { defaultValue: 'Shared detail group (optional)' })}>
        <input value={props.disclosureGroup || ''} onChange={event => property('disclosureGroup', event.target.value)} />
      </PropField>
      <ToggleField
        label={t('workbench.widgetDisclosure', { defaultValue: 'Show as an expandable detail group' })}
        checked={props.collapsible === true}
        onChange={checked => property('collapsible', checked)}
      />
      {props.collapsible === true && (
        <>
          <PropField label={t('workbench.disclosureTitle', { defaultValue: 'Detail group title' })}>
            <input value={props.disclosureTitle || ''} onChange={event => property('disclosureTitle', event.target.value)} />
          </PropField>
          <PropField label={t('workbench.disclosureIcon', { defaultValue: 'Detail group icon' })}>
            <select value={props.disclosureIcon || 'file'} onChange={event => property('disclosureIcon', event.target.value)}>
              {DISCLOSURE_ICONS.map(icon => (
                <option key={icon} value={icon}>
                  {t(`properties.shared.icon.${icon}`, { defaultValue: icon })}
                </option>
              ))}
              {props.disclosureIcon && !DISCLOSURE_ICONS.includes(props.disclosureIcon) && <option value={props.disclosureIcon}>{props.disclosureIcon}</option>}
            </select>
          </PropField>
        </>
      )}
      <SegmentedControl
        label={t('properties.shared.compactHeader', { defaultValue: 'In a compact header' })}
        value={compactMode}
        layout="stacked"
        hint={t('properties.shared.compactHeaderHint', {
          defaultValue:
            'Applies when this widget sits in a sticky container that turns compact while the page scrolls (container: Sticky -> Compact while scrolling).'
        })}
        onChange={value =>
          update({ properties: { ...props, hideWhenCompact: value === 'hide' ? true : undefined, showWhenCompact: value === 'only' ? true : undefined } })
        }
        options={[
          { value: 'always', label: t('properties.shared.compactAlways', { defaultValue: 'Always shown' }) },
          { value: 'hide', label: t('properties.shared.compactHide', { defaultValue: 'Hidden when compact' }) },
          { value: 'only', label: t('properties.shared.compactOnly', { defaultValue: 'Only when compact (short summary)' }) }
        ]}
      />
    </PropSection>
  );
}
