import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { DialogShell } from '../../../../components/ui';
import type { DatasetSemantics, PrivacyReview, SemanticsMetric } from './semanticsApi';
import { loadPrivacy, loadSemantics } from './semanticsApi';
import { MetricForm } from './MetricForm';
import { DatasetSetup } from './DatasetSetup';
import './semantics.css';

export type SemanticsView = { tab: 'metrics'; metric?: string | null } | { tab: 'fields' };

interface Props {
  datasetId: string | number;
  view: SemanticsView;
  onClose: () => void;
  /** something was saved: the builder reloads its field list */
  onChanged?: () => void;
}

const NEW = '__new__';

/**
 * Dataset semantics for administrators: the dataset's metrics (add / edit / delete) and its field setup.
 * Opened from the chart builder's field list and the dataset administration; the server allows it to ADMIN only.
 */
export const SemanticsDialog: React.FC<Props> = ({ datasetId, view, onClose, onChanged }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'metrics' | 'fields'>(view.tab);
  const [selected, setSelected] = useState<string>(view.tab === 'metrics' && view.metric ? view.metric : NEW);
  const [formKey, setFormKey] = useState(0);
  const [semantics, setSemantics] = useState<DatasetSemantics | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([loadSemantics(datasetId), loadPrivacy(datasetId).catch(() => null)]);
      setSemantics(s);
      setPrivacy(p);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [datasetId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const changed = async () => {
    await reload();
    onChanged?.();
  };
  const pick = (name: string) => {
    setSelected(name);
    setFormKey(k => k + 1);
    setNotice(null);
  };

  const metric: SemanticsMetric | null = selected === NEW ? null : semantics?.metrics.find(m => m.name === selected) || null;
  const tabs = [
    { id: 'metrics' as const, label: t('chartBuilder.semantics.tab.metrics', { defaultValue: 'Metrics' }) },
    { id: 'fields' as const, label: t('chartBuilder.semantics.tab.fields', { defaultValue: 'Set up dataset' }) }
  ];
  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    setTab(next.id);
    document.getElementById(`apb-sem-tab-${next.id}`)?.focus();
  };

  return (
    <DialogShell open onClose={onClose} width="min(1120px, 96vw)" labelledBy="apb-sem-title">
      <div className="apb-sem">
        <header className="apb-sem__top">
          <h2 id="apb-sem-title" className="apb-sem__title">
            {t('chartBuilder.semantics.title', { defaultValue: 'Dataset semantics' })}
            {semantics && <span className="apb-sem-muted"> · {semantics.name}</span>}
          </h2>
          <span className="apb-sem-badge" data-tone="neutral">
            {t('chartBuilder.semantics.adminOnly', { defaultValue: 'Administrators' })}
          </span>
          <div role="tablist" className="apb-sem-tabs" aria-label={t('chartBuilder.semantics.title', { defaultValue: 'Dataset semantics' })}>
            {tabs.map((x, i) => (
              <button
                key={x.id}
                id={`apb-sem-tab-${x.id}`}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                aria-controls="apb-sem-panel"
                tabIndex={tab === x.id ? 0 : -1}
                onClick={() => setTab(x.id)}
                onKeyDown={e => onTabKey(e, i)}
              >
                {x.label}
              </button>
            ))}
          </div>
          <button type="button" className="apb-sem-iconbtn" onClick={onClose} aria-label={t('chartBuilder.close', { defaultValue: 'Close' })}>
            <X size={16} />
          </button>
        </header>

        <div id="apb-sem-panel" role="tabpanel" aria-labelledby={`apb-sem-tab-${tab}`} className="apb-sem__body">
          {error && (
            <p className="apb-sem-problem" role="alert">
              {error}
            </p>
          )}
          {!semantics && !error && (
            <p className="apb-sem-muted" role="status">
              {t('chartBuilder.fields.loading', { defaultValue: 'Loading fields…' })}
            </p>
          )}
          {semantics && tab === 'metrics' && (
            <div className="apb-sem-metrics">
              <nav className="apb-sem-list" aria-label={t('chartBuilder.semantics.metric.list', { defaultValue: 'Metrics of the dataset' })}>
                <button type="button" className="apb-sem-btn apb-sem-btn--primary" onClick={() => pick(NEW)} aria-pressed={selected === NEW}>
                  <Plus size={14} aria-hidden="true" /> {t('chartBuilder.semantics.metric.new', { defaultValue: 'New metric' })}
                </button>
                <ul>
                  {semantics.metrics.map(m => (
                    <li key={m.name}>
                      <button
                        type="button"
                        aria-current={selected === m.name ? 'true' : undefined}
                        onClick={() => pick(m.name)}
                        title={m.valid ? m.expression || '' : m.error || ''}
                      >
                        <span className="apb-sem-list__label">{m.label || m.name}</span>
                        <code>{m.name}</code>
                        {!m.valid && (
                          <AlertTriangle
                            size={13}
                            className="apb-sem-list__bad"
                            aria-label={t('chartBuilder.semantics.metric.broken', { defaultValue: 'does not work' })}
                          />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                {semantics.metrics.length === 0 && (
                  <p className="apb-sem-muted">{t('chartBuilder.fields.noMetrics', { defaultValue: 'No metrics maintained for this dataset yet.' })}</p>
                )}
                {semantics.fields.length === 0 && (
                  <p className="apb-sem-note">
                    {t('chartBuilder.semantics.metric.noFields', {
                      defaultValue: 'The dataset has no fields yet. Discover them under "Set up dataset" first.'
                    })}
                  </p>
                )}
              </nav>
              <section
                className="apb-sem-metricpane"
                aria-label={metric ? metric.label || metric.name : t('chartBuilder.semantics.metric.new', { defaultValue: 'New metric' })}
              >
                {notice && (
                  <p className="apb-sem-okline" role="status">
                    {notice}
                  </p>
                )}
                {metric && !metric.valid && metric.error && (
                  <p className="apb-sem-warn">
                    <AlertTriangle size={14} aria-hidden="true" /> {metric.error}
                  </p>
                )}
                <MetricForm
                  key={`${selected}:${formKey}`}
                  datasetId={datasetId}
                  fields={semantics.fields}
                  metrics={semantics.metrics}
                  metric={metric}
                  hasTimeColumn={!!semantics.defaultTimeColumn}
                  onSaved={async name => {
                    await changed();
                    setSelected(name);
                    setFormKey(k => k + 1);
                    setNotice(t('chartBuilder.semantics.metric.saved', { defaultValue: 'Metric "{{name}}" saved - the chart builder offers it now.', name }));
                  }}
                  onDeleted={async name => {
                    await changed();
                    pick(NEW);
                    setNotice(t('chartBuilder.semantics.metric.deleted', { defaultValue: 'Metric "{{name}}" deleted.', name }));
                  }}
                  onCancel={onClose}
                />
              </section>
            </div>
          )}
          {semantics && tab === 'fields' && <DatasetSetup datasetId={datasetId} semantics={semantics} privacy={privacy} onChanged={changed} />}
        </div>
      </div>
    </DialogShell>
  );
};

export default SemanticsDialog;
