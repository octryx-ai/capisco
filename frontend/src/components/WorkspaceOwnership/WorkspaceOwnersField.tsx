import React from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  owners: string[];
  onChange: (owners: string[]) => void;
}

/** Splits typed user names on commas, blanks and line breaks; duplicates count once. */
export const parseUserNames = (text: string): string[] =>
  Array.from(new Set(text.split(/[\s,]+/).map(name => name.trim()).filter(Boolean)));

/** The owners of a workspace, set by an administrator; owners then manage builders in the workspace settings. */
const WorkspaceOwnersField: React.FC<Props> = ({ owners, onChange }) => {
  const { t } = useTranslation();
  return (
    <label className="wsa-field is-wide" htmlFor="wsa-owners">
      {t('ownership.owners.label', { defaultValue: 'Owners' })}{' '}
      <small>
        {t('ownership.owners.hint', {
          defaultValue: 'User names, separated by commas. Owners manage the members, settings, export and import of this workspace and build in it.'
        })}
      </small>
      <input
        id="wsa-owners"
        className="wsa-input"
        defaultValue={owners.join(', ')}
        key={owners.join(',')}
        onBlur={e => onChange(parseUserNames(e.target.value))}
      />
    </label>
  );
};

export default WorkspaceOwnersField;
