import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Loader2, Lock, Play, Trash2 } from 'lucide-react';
import type { Aggregate } from '../../../chartquery/types';
import type { MetricCheck, MetricDraft, SemanticsField, SemanticsMetric } from './semanticsApi';
import { checkMetric, deleteMetric, saveSemantics } from './semanticsApi';
import { MetricUsage } from './MetricUsage';
import { formatBySpec, parseFormatSpec } from '../../../viz/seriesFormat';
import { FORMAT_SUGGESTIONS, examples, insertAt, nameFromLabel, wrapAggregate } from './expression';

import { MetricExpressionHelper } from './MetricExpressionHelper';
const CHECK_DEBOUNCE_MS = 350;
const SAMPLE_RANGES = ['today', 'last 7 days', 'last 30 days'];

interface Props {
  datasetId: string | number;
  fields: SemanticsField[];
  metrics: SemanticsMetric[];
  /** the metric being edited; null = a new one */
  metric: SemanticsMetric | null;
  hasTimeColumn: boolean;
  onSaved: (name: string) => void;
  onDeleted: (name: string) => void;
  onCancel: () => void;
}

type CheckState = { status: 'idle' | 'checking' | 'done' | 'error'; result?: MetricCheck; error?: string };
type SampleState = { status: 'idle' | 'running' | 'done'; result?: MetricCheck };

const zone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

/** The sample in the metric's format (as charts will show it), otherwise as a plain number. */
const sampleText = (value: unknown, format: string | undefined, locale: string): string => {
  if (value === null || value === undefined) return '—';
  const plain = () => (typeof value === 'number' ? new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(value) : String(value));
  const spec = format ? parseFormatSpec(format.trim()) : null;
  return spec ? formatBySpec(typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value)) ? Number(value) : value, spec, plain) : plain();
};

/**
 * "Add metric" (ADMIN): label, name, expression, format and description of one dataset metric, validated live by the
 * server (POST …/metrics/validate, nothing saved). Pickers for fields, aggregates, operators and examples insert at the caret.
 */
export const MetricForm: React.FC<Props> = ({ datasetId, fields, metrics, metric, hasTimeColumn, onSaved, onDeleted, onCancel }) => {
  const { t, i18n } = useTranslation() as any;
  const editing = !!metric;
  const [draft, setDraft] = useState<MetricDraft>(() => ({
    name: metric?.name || '',
    label: metric?.label && metric.label !== metric.name ? metric.label : metric?.label || '',
    expression: metric?.expression || '',
    format: metric?.format || '',
    description: metric?.description || ''
  }));
  const [nameTouched, setNameTouched] = useState(editing);
  const [check, setCheck] = useState<CheckState>({ status: 'idle' });
  const [sample, setSample] = useState<SampleState>({ status: 'idle' });
  const [range, setRange] = useState('last 7 days');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [usedBy, setUsedBy] = useState(0);
  const [fieldQuery, setFieldQuery] = useState('');
  const area = useRef<HTMLTextAreaElement | null>(null);
  const seq = useRef(0);

  const set = (patch: Partial<MetricDraft>) => {
    setDraft(d => ({ ...d, ...patch }));
    setSample({ status: 'idle' });
    setSaveError(null);
  };

  // live check: the server parses, resolves and checks; the last request wins
  const key = JSON.stringify([draft.name, draft.expression, draft.format]);
  useEffect(() => {
    if (!draft.expression.trim() && !draft.name.trim()) {
      setCheck({ status: 'idle' });
      return;
    }
    const mine = ++seq.current;
    const abort = new AbortController();
    setCheck(c => ({ ...c, status: 'checking' }));
    const timer = setTimeout(() => {
      checkMetric(datasetId, draft, undefined, abort.signal)
        .then(result => {
          if (mine === seq.current) setCheck({ status: 'done', result });
        })
        .catch(e => {
          if (mine === seq.current && !abort.signal.aborted) setCheck({ status: 'error', error: e instanceof Error ? e.message : String(e) });
        });
    }, CHECK_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, datasetId]);

  const result = check.status === 'done' ? check.result : undefined;
  const problems = result?.problems || {};
  const valid = !!result?.valid && check.status === 'done';

  // writing into the expression at the caret
  const write = (edit: (text: string, start: number, end: number) => { text: string; caret: number }) => {
    const el = area.current;
    const text = draft.expression;
    const start = el ? (el.selectionStart ?? text.length) : text.length;
    const end = el ? (el.selectionEnd ?? text.length) : text.length;
    const next = edit(text, start, end);
    set({ expression: next.text });
    requestAnimationFrame(() => {
      if (!area.current) return;
      area.current.focus();
      area.current.setSelectionRange(next.caret, next.caret);
    });
  };
  const insert = (snippet: string) => write((text, s, e) => insertAt(text, s, e, snippet));
  const aggregate = (agg: Aggregate) => write((text, s, e) => wrapAggregate(text, s, e, agg));

  const onLabel = (label: string) => set(nameTouched ? { label } : { label, name: nameFromLabel(label) });

  const save = () => {
    setSaving(true);
    setSaveError(null);
    saveSemantics(datasetId, { metrics: [{ ...draft, name: draft.name.trim(), expression: draft.expression.trim() }] })
      .then(() => onSaved(draft.name.trim()))
      .catch(e => setSaveError(e instanceof Error ? e.message : String(e)))
      .finally(() => setSaving(false));
  };
  const remove = () => {
    if (!metric) return;
    setSaving(true);
    deleteMetric(datasetId, metric.name)
      .then(() => onDeleted(metric.name))
      .catch(e => {
        setSaveError(e instanceof Error ? e.message : String(e));
        setConfirmDelete(false);
      })
      .finally(() => setSaving(false));
  };
  const runSample = () => {
    setSample({ status: 'running' });
    checkMetric(datasetId, draft, { range: hasTimeColumn ? range : undefined, timeZone: zone() })
      .then(r => setSample({ status: 'done', result: r }))
      .catch(e =>
        setSample({
          status: 'done',
          result: { valid: false, problems: {}, fields: [], metrics: [], personal: [], breaks: [], sampleError: e instanceof Error ? e.message : String(e) }
        })
      );
  };

  const needle = fieldQuery.trim().toLowerCase();
  const fieldList = useMemo(
    () =>
      fields.filter(
        f =>
          !needle ||
          f.name.toLowerCase().includes(needle) ||
          String(f.label || '')
            .toLowerCase()
            .includes(needle)
      ),
    [fields, needle]
  );
  const otherMetrics = metrics.filter(m => m.name !== metric?.name);
  const exampleList = useMemo(
    () =>
      examples({
        textField: (
          fields.find(f => f.type === 'text' && !f.personal && /zone|status|decision|result|state|outcome/i.test(f.name)) ||
          fields.find(f => f.type === 'text' && !f.personal)
        )?.name,
        numberField: fields.find(f => f.type === 'number' && !f.personal)?.name,
        metrics: otherMetrics.filter(m => m.valid).map(m => m.name)
      }),
    [fields, otherMetrics]
  );

  const periodText = (r?: string | null) =>
    r && SAMPLE_RANGES.includes(r) ? t(`chartBuilder.semantics.sample.period.${r.replace(/\s+/g, '_')}`, { defaultValue: r }) : r || '';
  const statusId = 'apb-sem-expr-status';
  const nameId = 'apb-sem-name-problem';
  const formatId = 'apb-sem-format-problem';
  const labelOf = (name: string) => fields.find(f => f.name === name)?.label || name;

  return (
    <div className="apb-sem-metric">
      <div className="apb-sem-metric__form">
        <label className="apb-sem-field">
          <span>{t('chartBuilder.semantics.metric.label', { defaultValue: 'Label' })}</span>
          <input
            type="text"
            value={draft.label || ''}
            onChange={e => onLabel(e.target.value)}
            placeholder={t('chartBuilder.semantics.metric.labelPlaceholder', { defaultValue: 'e.g. Error rate' })}
          />
        </label>
        <label className="apb-sem-field">
          <span>{t('chartBuilder.semantics.metric.name', { defaultValue: 'Name (used in charts and other metrics)' })}</span>
          <input
            type="text"
            className="apb-sem-mono"
            value={draft.name}
            readOnly={editing}
            aria-readonly={editing}
            aria-invalid={!!problems.name}
            aria-describedby={problems.name ? nameId : undefined}
            onChange={e => {
              setNameTouched(true);
              set({ name: e.target.value });
            }}
            spellCheck={false}
          />
          {editing && (
            <small className="apb-sem-muted">
              {t('chartBuilder.semantics.metric.nameFixed', { defaultValue: 'The name is the key charts use; it stays. Create a new metric to change it.' })}
            </small>
          )}
          {problems.name && (
            <small id={nameId} className="apb-sem-problem">
              {problems.name}
            </small>
          )}
        </label>

        <label className="apb-sem-field">
          <span>{t('chartBuilder.semantics.metric.expression', { defaultValue: 'Expression' })}</span>
          <textarea
            ref={area}
            className="apb-sem-mono apb-sem-expr"
            rows={4}
            value={draft.expression}
            spellCheck={false}
            aria-invalid={!!problems.expression}
            aria-describedby={statusId}
            placeholder="count(*, zone = 'cancel')"
            onChange={e => set({ expression: e.target.value })}
          />
        </label>
        <div
          id={statusId}
          className="apb-sem-status"
          role="status"
          aria-live="polite"
          data-state={check.status === 'checking' ? 'checking' : check.status === 'error' ? 'error' : problems.expression ? 'error' : valid ? 'ok' : 'idle'}
        >
          {check.status === 'checking' && (
            <>
              <Loader2 size={14} className="apb-sem-spin" aria-hidden="true" /> {t('chartBuilder.semantics.metric.checking', { defaultValue: 'Checking…' })}
            </>
          )}
          {check.status === 'error' && (
            <>
              <AlertTriangle size={14} aria-hidden="true" /> {check.error}
            </>
          )}
          {check.status === 'done' && problems.expression && (
            <>
              <AlertTriangle size={14} aria-hidden="true" /> {problems.expression}
            </>
          )}
          {check.status === 'done' && !problems.expression && result && (
            <span className="apb-sem-ok">
              <Check size={14} aria-hidden="true" /> {t('chartBuilder.semantics.metric.expressionOk', { defaultValue: 'The expression is valid.' })}
              {result.fields.length > 0 && (
                <>
                  {' '}
                  {t('chartBuilder.semantics.metric.reads', { defaultValue: 'Reads:' })}{' '}
                  {result.fields.map(f => (
                    <code key={f}>{f}</code>
                  ))}
                </>
              )}
              {result.metrics.length > 0 && (
                <>
                  {' '}
                  {t('chartBuilder.semantics.metric.uses', { defaultValue: 'Uses:' })}{' '}
                  {result.metrics.map(m => (
                    <code key={m}>{m}</code>
                  ))}
                </>
              )}
            </span>
          )}
          {check.status === 'idle' && (
            <span className="apb-sem-muted">
              {t('chartBuilder.semantics.metric.idle', { defaultValue: 'Write an expression or pick from the helper on the right.' })}
            </span>
          )}
        </div>
        {result && result.personal.length > 0 && (
          <p className="apb-sem-note">
            <Lock size={13} aria-hidden="true" />{' '}
            {t('chartBuilder.semantics.metric.personal', {
              defaultValue: 'Counts personal data ({{fields}}) - allowed, a count never shows the values.',
              fields: result.personal.join(', ')
            })}
          </p>
        )}
        {result && result.breaks.length > 0 && (
          <div className="apb-sem-warn" role="alert">
            <AlertTriangle size={14} aria-hidden="true" />
            <div>
              <strong>{t('chartBuilder.semantics.metric.breaks', { defaultValue: 'Saving this stops other metrics from working:' })}</strong>
              <ul>
                {result.breaks.map(b => (
                  <li key={b.name}>
                    <code>{b.name}</code>: {b.error}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="apb-sem-row">
          <label className="apb-sem-field">
            <span>{t('chartBuilder.semantics.metric.format', { defaultValue: 'Format' })}</span>
            <input
              type="text"
              className="apb-sem-mono"
              list="apb-sem-formats"
              value={draft.format || ''}
              spellCheck={false}
              aria-invalid={!!problems.format}
              aria-describedby={problems.format ? formatId : undefined}
              placeholder="integer"
              onChange={e => set({ format: e.target.value })}
            />
            <datalist id="apb-sem-formats">
              {FORMAT_SUGGESTIONS.map(f => (
                <option key={f} value={f} />
              ))}
            </datalist>
            {problems.format && (
              <small id={formatId} className="apb-sem-problem">
                {problems.format}
              </small>
            )}
          </label>
        </div>
        <label className="apb-sem-field">
          <span>{t('chartBuilder.semantics.metric.description', { defaultValue: 'Description (shown to chart builders)' })}</span>
          <textarea rows={2} value={draft.description || ''} onChange={e => set({ description: e.target.value })} />
        </label>

        <div className="apb-sem-sample">
          <span className="apb-sem-lbl">{t('chartBuilder.semantics.sample.title', { defaultValue: 'Try it' })}</span>
          <div className="apb-sem-row apb-sem-row--wrap">
            {hasTimeColumn && (
              <select
                aria-label={t('chartBuilder.semantics.sample.rangeLabel', { defaultValue: 'Period of the sample' })}
                value={range}
                onChange={e => setRange(e.target.value)}
              >
                {SAMPLE_RANGES.map(r => (
                  <option key={r} value={r}>
                    {t(`chartBuilder.semantics.sample.period.${r.replace(/\s+/g, '_')}`, { defaultValue: r })}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="apb-sem-btn" onClick={runSample} disabled={!valid || sample.status === 'running'}>
              {sample.status === 'running' ? <Loader2 size={14} className="apb-sem-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {t('chartBuilder.semantics.sample.run', { defaultValue: 'Calculate value' })}
            </button>
          </div>
          {!hasTimeColumn && (
            <small className="apb-sem-muted">
              {t('chartBuilder.semantics.sample.whole', { defaultValue: 'The dataset has no default time field: the value covers all its rows.' })}
            </small>
          )}
          {sample.status === 'done' && sample.result && (
            <p className="apb-sem-sample__out" role="status">
              {sample.result.sample ? (
                <>
                  <strong className="apb-sem-sample__value">{sampleText(sample.result.sample.value, draft.format, i18n?.language || 'en')}</strong>
                  <span className="apb-sem-muted">
                    {sample.result.sample.timeColumn
                      ? t('chartBuilder.semantics.sample.over', {
                          defaultValue: '{{range}} on {{field}} · {{ms}} ms',
                          range: periodText(sample.result.sample.range),
                          field: labelOf(sample.result.sample.timeColumn),
                          ms: sample.result.sample.executionTimeMs ?? '–'
                        })
                      : t('chartBuilder.semantics.sample.overAll', { defaultValue: 'all rows · {{ms}} ms', ms: sample.result.sample.executionTimeMs ?? '–' })}
                  </span>
                </>
              ) : (
                <span className="apb-sem-problem">
                  {sample.result.sampleError || problems.expression || t('chartBuilder.semantics.sample.failed', { defaultValue: 'No value.' })}
                </span>
              )}
            </p>
          )}
        </div>

        {saveError && (
          <p className="apb-sem-problem" role="alert">
            {saveError}
          </p>
        )}
        <div className="apb-sem-actions">
          {editing && !confirmDelete && (
            <button
              type="button"
              className="apb-sem-btn apb-sem-btn--danger-ghost"
              onClick={() => {
                setUsedBy(0);
                setConfirmDelete(true);
              }}
              disabled={saving}
            >
              <Trash2 size={14} aria-hidden="true" /> {t('chartBuilder.semantics.metric.delete', { defaultValue: 'Delete metric' })}
            </button>
          )}
          {editing && confirmDelete && (
            <span
              className="apb-sem-confirm"
              role="group"
              aria-label={t('chartBuilder.semantics.metric.deleteConfirm', {
                defaultValue: 'Delete "{{name}}"? Charts that use it stop working.',
                name: metric?.name
              })}
            >
              <span>
                {t('chartBuilder.semantics.metric.deleteConfirm', { defaultValue: 'Delete "{{name}}"? Charts that use it stop working.', name: metric?.name })}
              </span>
              <button type="button" className="apb-sem-btn apb-sem-btn--danger" onClick={remove} disabled={saving}>
                {usedBy > 0
                  ? t('chartBuilder.semantics.usage.deleteAnyway', { defaultValue: 'Delete anyway' })
                  : t('chartBuilder.semantics.metric.deleteYes', { defaultValue: 'Delete' })}
              </button>
              <button type="button" className="apb-sem-btn" onClick={() => setConfirmDelete(false)}>
                {t('chartBuilder.cancel', { defaultValue: 'Cancel' })}
              </button>
              {metric && <MetricUsage datasetId={datasetId} name={metric.name} onUsed={setUsedBy} />}
            </span>
          )}
          <span className="apb-sem-spacer" />
          <button type="button" className="apb-sem-btn" onClick={onCancel}>
            {t('chartBuilder.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" className="apb-sem-btn apb-sem-btn--primary" onClick={save} disabled={!valid || saving}>
            {editing
              ? t('chartBuilder.semantics.metric.save', { defaultValue: 'Save metric' })
              : t('chartBuilder.semantics.metric.create', { defaultValue: 'Create metric' })}
          </button>
        </div>
      </div>

      <MetricExpressionHelper
        t={t}
        fields={fields}
        metrics={metrics}
        otherMetrics={otherMetrics}
        fieldList={fieldList}
        exampleList={exampleList}
        fieldQuery={fieldQuery}
        setFieldQuery={setFieldQuery}
        insert={insert}
        aggregate={aggregate}
        set={set}
      />
    </div>
  );
};

export default MetricForm;
