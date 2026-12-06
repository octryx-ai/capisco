import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loading } from '../../ui';
import { errorsOf } from './ontologyApi';
import type { OntologyEditor } from './useOntologyEditor';
import type { ElementKind, VersionChange } from './ontologyTypes';

interface VersionDiffProps {
  editor: OntologyEditor;
  from: number;
  to: number;
}

/** What changed from one version to another, element by element, with the fields that differ. */
export const VersionDiff: React.FC<VersionDiffProps> = ({ editor, from, to }) => {
  const { t } = useTranslation();
  const [changes, setChanges] = useState<VersionChange[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    setChanges(null);
    setFailed(null);
    editor.api.diff(editor.workspace, from, to).then(setChanges).catch(e => setFailed(errorsOf(e, '')[0]));
  }, [editor.api, editor.workspace, from, to]);

  const kindLabel = (kind: ElementKind) => ({
    type: t('ontology.tab.types', { defaultValue: 'Types' }),
    relation: t('ontology.tab.relations', { defaultValue: 'Relations' }),
    timeEvent: t('ontology.tab.events', { defaultValue: 'Time events' }),
    taxonomy: t('ontology.tab.taxonomies', { defaultValue: 'Taxonomies' }),
    specialization: t('ontology.version.isa', { defaultValue: 'Is-a' })
  })[kind];
  const changeLabel = (change: VersionChange['change']) =>
    change === 'added' ? t('ontology.version.added', { defaultValue: 'added' })
      : change === 'removed' ? t('ontology.version.removed', { defaultValue: 'removed' })
      : t('ontology.version.changed', { defaultValue: 'changed' });

  if (failed !== null) {
    return <p className="ont-errors" role="alert">{failed || t('ontology.version.diffFailed', { defaultValue: 'The versions could not be compared.' })}</p>;
  }
  if (!changes) return <Loading inline />;
  if (!changes.length) return <p className="ont-hint">{t('ontology.version.same', { defaultValue: 'v{{from}} and v{{to}} are the same.', from, to })}</p>;
  return (
    <table className="ont-table" aria-label={t('ontology.version.diffLabel', { defaultValue: 'Changes from v{{from}} to v{{to}}', from, to })}>
      <thead>
        <tr>
          <th>{t('ontology.version.element', { defaultValue: 'Element' })}</th>
          <th>{t('ontology.version.kind', { defaultValue: 'Kind' })}</th>
          <th>{t('ontology.version.change', { defaultValue: 'Change' })}</th>
          <th>{t('ontology.version.fields', { defaultValue: 'Fields' })}</th>
        </tr>
      </thead>
      <tbody>
        {changes.map(c => (
          <tr key={`${c.kind}:${c.key}`}>
            <td><strong>{c.name}</strong> <code>{c.key}</code></td>
            <td>{kindLabel(c.kind)}</td>
            <td><span className={`ont-diff ont-diff--${c.change}`}>{changeLabel(c.change)}</span></td>
            <td>{c.fields.map(f => <code key={f} className="ont-field-name">{f}</code>)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
