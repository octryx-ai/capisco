import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Database } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { Dataset } from '../../types';
import '../props/props.css';
import { QueryLibraryMenu } from './pageQueries/QueryLibraryMenu';
import { PageQueryItem } from './pageQueries/PageQueryItem';
import { queryUsage } from '../widgeteditor/model/usage';
import { useIsAdmin } from '../widgeteditor/useIsAdmin';

/**
 * The page's named queries: defined once (name + dataset + SQL) and read by widgets via queryName or {{queries.<name>.data}}.
 * Shows what each query delivers and which tiles read it; saved to the layout JSON under "queries".
 */

interface Props {
  datasets: Dataset[];
  /** Inside a settings card: the card carries the title, the block drops its own heading. */
  embedded?: boolean;
}

const cleanName = (name: string) => name.replace(/[^A-Za-z0-9_]/g, '_');

export const PageQueriesSection: React.FC<Props> = ({ datasets, embedded = false }) => {
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const setPageQueries = useAppBuilderStore(s => s.setPageQueries);
  const runPageQuery = useAppBuilderStore(s => s.runPageQuery);
  const queryStates = useAppBuilderStore(s => s.queryStates);
  const containers = useAppBuilderStore(s => s.containers);
  const isAdmin = useIsAdmin();
  const [expanded, setExpanded] = useState<string | null>(null);
  const { t } = useTranslation();

  const list = Object.values(pageQueries);
  const usages = useMemo(() => Object.fromEntries(list.map(q => [q.name, queryUsage(q.name, containers, pageQueries)])), [pageQueries, containers]);
  const replaceAll = (next: PageQueryDef[]) => setPageQueries(next);
  const updateOne = (name: string, patch: Partial<PageQueryDef>) => replaceAll(list.map(q => (q.name === name ? { ...q, ...patch } : q)));
  const defaultDataset = datasets.length > 0 ? String(datasets[0].id) : '';

  const rename = (oldName: string, newName: string) => {
    const clean = cleanName(newName.trim());
    if (!clean || list.some(q => q.name === clean && q.name !== oldName)) return;
    replaceAll(
      list.map(q => ({
        ...q,
        name: q.name === oldName ? clean : q.name,
        contextQuery: q.contextQuery === oldName ? clean : q.contextQuery,
        derive: q.derive?.from === oldName ? { ...q.derive, from: clean } : q.derive
      }))
    );
    setExpanded(clean);
  };

  const add = () => {
    let i = 1;
    while (list.some(q => q.name === `query${i}`)) i += 1;
    const name = `query${i}`;
    // Empty rather than placeholder SQL: a new query only runs once the user
    // has entered a statement of their own and clicked run.
    replaceAll([...list, { name, datasetId: defaultDataset, sql: '', runOnLoad: false, limit: 100 }]);
    setExpanded(name);
  };

  const applyTemplate = (template: any) => {
    let name = cleanName(String(template.name || 'query'));
    let i = 1;
    while (list.some(q => q.name === name)) {
      name = cleanName(`${template.name}_${i}`);
      i += 1;
    }
    replaceAll([
      ...list,
      {
        name,
        datasetId: template.datasetId != null ? String(template.datasetId) : defaultDataset,
        sql: template.sql || '',
        runOnLoad: false,
        limit: 100
      }
    ]);
    setExpanded(name);
  };

  return (
    <div className={`apb-pq-section${embedded ? '' : ' apb-pq-section--standalone'}`}>
      <div className="apb-pq-section__head">
        {!embedded && (
          <h4 className="apb-pq-section__title">
            <Database size={14} aria-hidden="true" /> {t('editor.pageQueries', { defaultValue: 'Page queries' })}
          </h4>
        )}
        {/* a new query is SQL: administrators only (a tile's data is chosen by fields in its editor) */}
        {isAdmin && <QueryLibraryMenu onAdd={add} onApply={applyTemplate} />}
      </div>
      <p className="apb-prop-field__hint">
        {t('widgetEditor.overview.intro', {
          defaultValue: 'Which query feeds which tile. A click on a tile opens its editor; a double-click on a tile in the page does the same.'
        })}
      </p>
      {isAdmin && (
        <p className="apb-prop-field__hint">
          {t('pageQueries.intro', {
            defaultValue:
              'Define once, use in widgets through {{queryName}} or bind as {{binding}}. The placeholders {{field}}, {{param}}, {{filter}} and {{input}} are resolved when the query runs; dependent queries re-run automatically on selection, filter and data changes.',
            queryName: 'queryName',
            binding: '{{queries.name.data}}',
            field: '${field}',
            param: '${param.x}',
            filter: '${filter.x}',
            input: '${input.x}'
          })}
        </p>
      )}
      {list.length === 0 && <p className="apb-prop-note">{t('pageQueries.none', { defaultValue: 'No query defined yet.' })}</p>}
      {list.map(q => (
        <PageQueryItem
          key={q.name}
          query={q}
          queries={list}
          datasets={datasets}
          state={queryStates[q.name]}
          usage={usages[q.name]}
          canSeeSql={isAdmin}
          open={expanded === q.name}
          onToggle={() => setExpanded(expanded === q.name ? null : q.name)}
          onChange={patch => updateOne(q.name, patch)}
          onRename={next => rename(q.name, next)}
          onRun={() => void runPageQuery(q.name, { force: true })}
          onRemove={() => replaceAll(list.filter(other => other.name !== q.name))}
        />
      ))}
    </div>
  );
};

export default PageQueriesSection;
