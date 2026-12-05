import { Lock } from 'lucide-react';
import type { Aggregate } from '../../../chartquery/types';
import type { MetricDraft, SemanticsField, SemanticsMetric } from './semanticsApi';
import { AGGREGATES, CONDITION_WORDS, OPERATORS } from './expression';
import type { Example } from './expression';
import type { TFunc } from '../../../../utils/translateFunction';

const TYPE_MARK: Record<string, string> = { time: '⏱', text: 'Aa', number: '#', boolean: '✓' };

type MetricExpressionHelperProps = {
  t: TFunc;
  fields: SemanticsField[];
  metrics: SemanticsMetric[];
  otherMetrics: SemanticsMetric[];
  fieldList: SemanticsField[];
  exampleList: Example[];
  fieldQuery: string;
  setFieldQuery: (value: string) => void;
  insert: (snippet: string) => void;
  aggregate: (agg: Aggregate) => void;
  set: (patch: Partial<MetricDraft>) => void;
};

/** The expression helper beside the metric form: aggregates, fields, other metrics, operators and examples to insert. */
export function MetricExpressionHelper({
  t,
  fields,
  metrics,
  otherMetrics,
  fieldList,
  exampleList,
  fieldQuery,
  setFieldQuery,
  insert,
  aggregate,
  set
}: MetricExpressionHelperProps) {
  return (
    <>
      <aside className="apb-sem-helper" aria-label={t('chartBuilder.semantics.helper.title', { defaultValue: 'Expression helper' })}>
        <p className="apb-sem-lbl">{t('chartBuilder.semantics.helper.aggregates', { defaultValue: 'Aggregate' })}</p>
        <div className="apb-sem-chips">
          {AGGREGATES.map(a => (
            <button
              key={a}
              type="button"
              className="apb-sem-chip apb-sem-mono"
              onClick={() => aggregate(a)}
              title={t('chartBuilder.semantics.helper.aggregateHint', { defaultValue: 'Insert {{agg}}( … ) - around the selected field, if any', agg: a })}
            >
              {a}
            </button>
          ))}
        </div>
        <p className="apb-sem-lbl">{t('chartBuilder.semantics.helper.operators', { defaultValue: 'Operators and conditions' })}</p>
        <div className="apb-sem-chips">
          {[...OPERATORS, ...CONDITION_WORDS].map(o => (
            <button
              key={o}
              type="button"
              className="apb-sem-chip apb-sem-mono"
              onClick={() => insert(o === ',' ? ', ' : o === '(' || o === ')' ? o : ` ${o} `)}
            >
              {o}
            </button>
          ))}
        </div>
        <p className="apb-sem-muted">
          {t('chartBuilder.semantics.helper.conditionHint', {
            defaultValue: "A condition goes after a comma inside the aggregate: count(*, status = 'failed')."
          })}
        </p>

        <p className="apb-sem-lbl">{t('chartBuilder.semantics.helper.fields', { defaultValue: 'Fields' })}</p>
        <input
          type="search"
          value={fieldQuery}
          onChange={e => setFieldQuery(e.target.value)}
          placeholder={t('chartBuilder.fields.search', { defaultValue: 'Search field' })}
          aria-label={t('chartBuilder.fields.search', { defaultValue: 'Search field' })}
        />
        <ul className="apb-sem-pick" aria-label={t('chartBuilder.semantics.helper.fields', { defaultValue: 'Fields' })}>
          {fieldList.map(f => (
            <li key={f.name}>
              <button
                type="button"
                onClick={() => insert(f.name)}
                title={f.personal ? t('chartBuilder.semantics.helper.personalField', { defaultValue: 'Personal data: only count / count_distinct' }) : f.name}
              >
                <span className="apb-cb-type" data-kind={f.type} aria-hidden="true">
                  {TYPE_MARK[f.type] || '?'}
                </span>
                <span className="apb-sem-pick__label">{f.label || f.name}</span>
                <code>{f.name}</code>
                {f.personal && <Lock size={12} aria-label={t('chartBuilder.fields.personal', { defaultValue: 'personal data' })} />}
              </button>
            </li>
          ))}
          {fieldList.length === 0 && <li className="apb-sem-muted">{t('chartBuilder.fields.none', { defaultValue: 'No field matches.' })}</li>}
        </ul>

        {otherMetrics.length > 0 && (
          <>
            <p className="apb-sem-lbl">{t('chartBuilder.semantics.helper.metrics', { defaultValue: 'Other metrics' })}</p>
            <ul className="apb-sem-pick">
              {otherMetrics.map(m => (
                <li key={m.name}>
                  <button type="button" onClick={() => insert(m.name)} disabled={!m.valid} title={m.valid ? m.expression || m.name : m.error || ''}>
                    <span className="apb-cb-type" data-kind="metric" aria-hidden="true">
                      Σ
                    </span>
                    <span className="apb-sem-pick__label">{m.label || m.name}</span>
                    <code>{m.name}</code>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="apb-sem-lbl">{t('chartBuilder.semantics.helper.examples', { defaultValue: 'Examples' })}</p>
        <ul className="apb-sem-examples">
          {exampleList.map(x => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => set({ expression: x.text })}
                aria-label={t('chartBuilder.semantics.helper.useExample', { defaultValue: 'Use example {{text}}', text: x.text })}
              >
                <code>{x.text}</code>
                <span className="apb-sem-muted">{t(`chartBuilder.semantics.example.${x.id}`, { defaultValue: x.hint })}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </>
  );
}
