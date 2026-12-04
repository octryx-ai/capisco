import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection } from '../../../props';
import { RoleGroupMultiSelect } from '../../../common/RoleGroupMultiSelect';
import type { ContainerSectionProps } from './containerTypes';

const list = (value: unknown) =>
  String(value ?? '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);

/** Who gets the container and where it exists: roles, groups, installations (stages). */
export const ContainerAccessSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const c = container as typeof container & { stages?: string };
  const summary =
    [list(c.stages).join(', '), [...list(c.visibleRoles), ...list(c.visibleGroups)].join(', ')].filter(Boolean).join(' · ') ||
    t('props.container.summaryEveryone', { defaultValue: 'Everyone, everywhere' });
  return (
    <PropSection
      id="container.access"
      icon={<ShieldCheck />}
      title={t('props.container.sectionAccess', { defaultValue: 'Visibility & access' })}
      summary={summary}
    >
      <RoleGroupMultiSelect
        kind="roles"
        label={t('visibility.visibleForRoles', { defaultValue: 'Visible for roles' })}
        value={c.visibleRoles || ''}
        onChange={next => update({ visibleRoles: next })}
      />
      <RoleGroupMultiSelect
        kind="groups"
        label={t('visibility.visibleForGroups', { defaultValue: 'Visible for groups' })}
        value={c.visibleGroups || ''}
        onChange={next => update({ visibleGroups: next })}
        helpText={t('visibility.help', { defaultValue: 'Hidden in the viewer for users without a matching role/group; always visible in the editor.' })}
      />
      <PropField
        label={t('properties.shared.stages', { defaultValue: 'Stages' })}
        hint={t('properties.shared.containerStagesHelp', {
          defaultValue: 'Only on these installations (comma-separated, e.g. non-prod); elsewhere the container does not exist. Empty = everywhere.'
        })}
      >
        <input
          type="text"
          value={c.stages || ''}
          placeholder="non-prod"
          onChange={event => update({ stages: event.target.value.trim() ? event.target.value : undefined } as any)}
        />
      </PropField>
    </PropSection>
  );
};
