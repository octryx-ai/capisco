import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { loadMetricUsage } from './semanticsApi';
import type { MetricUsageEntry } from './semanticsApi';
import './semantics.css';

type State = { status: 'loading' } | { status: 'done'; usages: MetricUsageEntry[] } | { status: 'error'; error: string };

/**
 * Confirm step of a metric delete (ADMIN): lists the published charts that use the metric, as reported by the server.
 * Deleting stays possible (those charts then show an error until rebuilt), and a failed check does not block it.
 */
export const MetricUsage: React.FC<{ datasetId: string | number; name: string; onUsed?: (n: number) => void }> = ({ datasetId, name, onUsed }) => {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ status: 'loading' });
  useEffect(() => {
    const abort = new AbortController();
    setState({ status: 'loading' });
    loadMetricUsage(datasetId, name, abort.signal)
      .then(r => {
        if (!abort.signal.aborted) {
          setState({ status: 'done', usages: r.usages || [] });
          onUsed?.((r.usages || []).length);
        }
      })
      .catch(e => {
        if (abort.signal.aborted || e?.name === 'AbortError') return;
        setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      });
    return () => abort.abort();
  }, [datasetId, name]);

  if (state.status === 'loading') {
    return (
      <p className="apb-mu apb-mu--muted" role="status">
        {t('chartBuilder.semantics.usage.checking', { defaultValue: 'Checking which published pages use this metric…' })}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p className="apb-mu apb-mu--warn" role="alert">
        {t('chartBuilder.semantics.usage.failed', {
          defaultValue: 'Could not check where the metric is used: {{error}}. Deleting is still possible.',
          error: state.error
        })}
      </p>
    );
  }
  if (!state.usages.length) {
    return (
      <p className="apb-mu apb-mu--muted" role="status">
        {t('chartBuilder.semantics.usage.none', { defaultValue: 'No chart on a published page uses this metric.' })}
      </p>
    );
  }
  return (
    <div className="apb-mu apb-mu--warn" role="alert" data-usages={state.usages.length}>
      <AlertTriangle size={14} aria-hidden="true" />
      <div>
        <span>
          {t('chartBuilder.semantics.usage.used', {
            defaultValue: 'Charts on published pages use this metric ({{n}}). After deleting, they show an error until they are rebuilt:',
            n: state.usages.length
          })}
        </span>
        <ul>
          {state.usages.map(u => (
            <li key={`${u.pageId}:${u.query}`}>
              {t('chartBuilder.semantics.usage.item', {
                defaultValue: '{{page}} (page {{id}}) · query {{query}}',
                page: u.pageName || u.slug || u.pageId,
                id: u.pageId,
                query: u.query
              })}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default MetricUsage;
