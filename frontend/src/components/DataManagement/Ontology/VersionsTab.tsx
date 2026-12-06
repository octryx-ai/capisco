import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitCompare, History } from 'lucide-react';
import { EmptyState } from '../../ui';
import { VersionDiff } from './VersionDiff';
import type { OntologyEditor } from './useOntologyEditor';

/** Every version of the ontology, the differences between two, and publishing an archived one again. */
export const VersionsTab: React.FC<{ editor: OntologyEditor }> = ({ editor }) => {
  const { t } = useTranslation();
  const versions = editor.overview?.versions || [];
  const [compare, setCompare] = useState<{ from: number; to: number } | null>(null);
  if (!versions.length) return <EmptyState icon={History} title={t('ontology.version.none', { defaultValue: 'No versions yet' })} />;
  const stateLabel = (state: string) =>
    state === 'PUBLISHED'
      ? t('ontology.version.published', { defaultValue: 'Published' })
      : state === 'DRAFT'
        ? t('ontology.version.draft', { defaultValue: 'Draft' })
        : t('ontology.version.archived', { defaultValue: 'Archived' });
  return (
    <div className="ont-stack">
    <table className="ont-table">
      <thead>
        <tr>
          <th>{t('ontology.version.number', { defaultValue: 'Version' })}</th>
          <th>{t('ontology.version.state', { defaultValue: 'State' })}</th>
          <th>{t('ontology.version.content', { defaultValue: 'Accepted' })}</th>
          <th>{t('ontology.version.by', { defaultValue: 'Published by' })}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {versions.map(v => (
          <tr key={v.versionNumber}>
            <td>v{v.versionNumber}</td>
            <td>{stateLabel(v.state)}</td>
            <td>
              {t('ontology.version.counts', {
                defaultValue: '{{types}} types, {{relations}} relations, {{taxonomies}} taxonomies, {{events}} time events',
                types: v.acceptedTypes, relations: v.acceptedRelations, taxonomies: v.acceptedTaxonomies ?? 0, events: v.acceptedTimeEvents
              })}
            </td>
            <td>{v.publishedBy ? `${v.publishedBy} · ${String(v.publishedAt || '').slice(0, 16).replace('T', ' ')}` : '-'}</td>
            <td className="ont-nowrap">
              {versions.some(o => o.versionNumber < v.versionNumber) && (
                <button type="button" className="btn-ghost ont-small"
                  onClick={() => setCompare({ from: Math.max(...versions.filter(o => o.versionNumber < v.versionNumber).map(o => o.versionNumber)), to: v.versionNumber })}>
                  <GitCompare className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  {t('ontology.version.compare', { defaultValue: 'Changes' })}
                </button>
              )}
              {v.state === 'ARCHIVED' && (
                <button type="button" className="btn-outline ont-small" disabled={editor.busy} onClick={() => editor.activate(v.versionNumber)}>
                  {t('ontology.version.activate', { defaultValue: 'Publish again' })}
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {compare && (
      <section aria-label={t('ontology.version.diffTitle', { defaultValue: 'Changes' })}>
        <div className="ont-row ont-row--tight">
          <h4 className="ont-subtitle">{t('ontology.version.diffHeading', { defaultValue: 'From' })}</h4>
          <select aria-label={t('ontology.version.from', { defaultValue: 'From version' })} value={compare.from}
            onChange={e => setCompare({ ...compare, from: Number(e.target.value) })}>
            {versions.map(o => <option key={o.versionNumber} value={o.versionNumber}>v{o.versionNumber}</option>)}
          </select>
          <span>→</span>
          <select aria-label={t('ontology.version.to', { defaultValue: 'To version' })} value={compare.to}
            onChange={e => setCompare({ ...compare, to: Number(e.target.value) })}>
            {versions.map(o => <option key={o.versionNumber} value={o.versionNumber}>v{o.versionNumber}</option>)}
          </select>
        </div>
        <VersionDiff editor={editor} from={compare.from} to={compare.to} />
      </section>
    )}
    </div>
  );
};
