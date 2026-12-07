import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitCompare } from 'lucide-react';
import { PageHeader } from '../../ui/Layout';
import { CxBadge, CxCard, CxTableCard } from '../../ui/CxTable';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';
import { VersionDiff } from './VersionDiff';
import type { OntologyEditor } from './useOntologyEditor';

/** Every version of the ontology, the differences between two, and publishing an archived one again. */
export const VersionsTab: React.FC<{ editor: OntologyEditor }> = ({ editor }) => {
  const { t } = useTranslation();
  const compareId = useId();
  const versions = editor.overview?.versions || [];
  const [compare, setCompare] = useState<{ from: number; to: number } | null>(null);
  const stateLabel = (state: string) =>
    state === 'PUBLISHED'
      ? t('ontology.version.published', { defaultValue: 'Published' })
      : state === 'DRAFT'
        ? t('ontology.version.draft', { defaultValue: 'Draft' })
        : t('ontology.version.archived', { defaultValue: 'Archived' });
  const title = t('ontology.tab.versions', { defaultValue: 'Versions' });
  return (
    <div className="ont-stack">
      <PageHeader title={title} count={versions.length} />
      <CxTableCard caption={title} hasRows={versions.length > 0}
        empty={t('ontology.version.none', { defaultValue: 'No versions yet' })}
        columns={[
          { label: t('ontology.version.number', { defaultValue: 'Version' }), width: '6rem' },
          { label: t('ontology.version.state', { defaultValue: 'State' }), width: '8rem' },
          { label: t('ontology.version.content', { defaultValue: 'Accepted' }) },
          { label: t('ontology.version.by', { defaultValue: 'Published by' }) },
          { label: t('lists.col.actions', { defaultValue: 'Actions' }), hidden: true, align: 'right', width: '13rem' }
        ]}>
        {versions.map(v => (
          <tr key={v.versionNumber}>
            <td><span className="cx-table__name">v{v.versionNumber}</span></td>
            <td><CxBadge tone={v.state === 'PUBLISHED' ? 'ok' : v.state === 'DRAFT' ? 'warn' : 'idle'}>{stateLabel(v.state)}</CxBadge></td>
            <td>
              {t('ontology.version.counts', {
                defaultValue: '{{types}} types, {{relations}} relations, {{taxonomies}} taxonomies, {{events}} time events',
                types: v.acceptedTypes, relations: v.acceptedRelations, taxonomies: v.acceptedTaxonomies ?? 0, events: v.acceptedTimeEvents
              })}
            </td>
            <td>{v.publishedBy ? `${v.publishedBy} · ${String(v.publishedAt || '').slice(0, 16).replace('T', ' ')}` : '-'}</td>
            <td className="text-right">
              <div className="cx-table__actions">
                {versions.some(o => o.versionNumber < v.versionNumber) && (
                  <button type="button" className="cx-btn"
                    onClick={() => setCompare({ from: Math.max(...versions.filter(o => o.versionNumber < v.versionNumber).map(o => o.versionNumber)), to: v.versionNumber })}>
                    <GitCompare size={14} aria-hidden="true" />
                    {t('ontology.version.compare', { defaultValue: 'Changes' })}
                  </button>
                )}
                {v.state === 'ARCHIVED' && (
                  <button type="button" className="cx-btn" disabled={editor.busy} onClick={() => editor.activate(v.versionNumber)}>
                    {t('ontology.version.activate', { defaultValue: 'Publish again' })}
                  </button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </CxTableCard>
      {compare && (
        <CxCard title={t('ontology.version.diffTitle', { defaultValue: 'Changes' })}>
          <CxFieldGrid>
            <CxField label={t('ontology.version.from', { defaultValue: 'From version' })} htmlFor={`${compareId}-from`}>
              <select id={`${compareId}-from`} className="cx-dlg-input" value={compare.from}
                onChange={e => setCompare({ ...compare, from: Number(e.target.value) })}>
                {versions.map(o => <option key={o.versionNumber} value={o.versionNumber}>v{o.versionNumber}</option>)}
              </select>
            </CxField>
            <CxField label={t('ontology.version.to', { defaultValue: 'To version' })} htmlFor={`${compareId}-to`}>
              <select id={`${compareId}-to`} className="cx-dlg-input" value={compare.to}
                onChange={e => setCompare({ ...compare, to: Number(e.target.value) })}>
                {versions.map(o => <option key={o.versionNumber} value={o.versionNumber}>v{o.versionNumber}</option>)}
              </select>
            </CxField>
          </CxFieldGrid>
          <VersionDiff editor={editor} from={compare.from} to={compare.to} />
        </CxCard>
      )}
    </div>
  );
};
