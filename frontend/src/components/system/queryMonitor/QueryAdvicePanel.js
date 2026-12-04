import React, { useEffect, useState } from 'react';
import { ArrowRight, Lightbulb, ListTree, Play, X } from 'lucide-react';

/**
 * What a query plan suggests, as recommendations and nothing else: an advisor reads one plan of one query and
 * cannot weigh write costs or other users of the table, so the decision stays with an administrator.
 */
export function AdvicePanel({ advice, onMeasure, onAdopt, onClose, t }) {
  const [model, setModel] = useState('');
  const models = advice.models || [];

  useEffect(() => {
    if (models.length === 1) setModel(models[0].uuid);
  }, [models]);

  if (advice.isRunning) {
    return (
      <section className="cx-dlg-section cx-qm-advice" data-testid="qm-advice">
        <p className="cx-dlg-text cx-dlg-muted">{t('queryMonitor.working', { defaultValue: 'Working...' })}</p>
      </section>
    );
  }
  if (!advice.ok) {
    return (
      <section className="cx-dlg-section cx-qm-advice" data-testid="qm-advice">
        <div className="cx-notice cx-notice--danger" role="alert">
          <div className="cx-notice__body">
            <span className="cx-notice__text">{advice.message || t('queryMonitor.planUnreadable', { defaultValue: 'The plan could not be read.' })}</span>
          </div>
        </div>
      </section>
    );
  }

  const tone = { CERTAIN: 'cx-badge--danger', LIKELY: 'cx-badge--warn', WORTH_A_LOOK: '' };
  const confidenceLabel = c =>
    c === 'CERTAIN'
      ? t('queryMonitor.certain', { defaultValue: 'the plan says so' })
      : c === 'LIKELY'
        ? t('queryMonitor.likely', { defaultValue: 'likely' })
        : t('queryMonitor.worthALook', { defaultValue: 'worth a look' });

  return (
    <section className="cx-dlg-section cx-qm-advice" data-testid="qm-advice">
      <div className="cx-dlg-section__head" style={{ alignItems: 'flex-start' }}>
        <div className="cx-dlg-section__titles">
          <h3 className="cx-dlg-section__title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Lightbulb size={13} aria-hidden="true" />
            {t('queryMonitor.advise', { defaultValue: 'What would help' })}
            {advice.engine && (
              <span className="cx-badge cx-badge--sm" data-testid="qm-advice-engine" title={t('queryMonitor.engine', { defaultValue: 'Database engine' })}>
                {advice.engine}
              </span>
            )}
          </h3>
          <p className="cx-dlg-strong" style={{ margin: '4px 0 0' }}>
            {advice.message}
          </p>
          <p className="cx-dlg-section__help">
            {t('queryMonitor.adviceHint', {
              defaultValue: 'Recommendations from this one plan. Nothing here is applied - an administrator decides what is worth doing.'
            })}
          </p>
        </div>
        <div className="cx-dlg-section__actions">
          {!advice.analysed && advice.measurable !== false && (
            <button type="button" onClick={onMeasure} className="cx-btn">
              <Play size={13} aria-hidden="true" />
              {t('queryMonitor.measure', { defaultValue: 'Measure it (runs the query)' })}
            </button>
          )}
          <button type="button" onClick={onClose} className="cx-btn cx-btn--icon" aria-label={t('close', { defaultValue: 'Close' })}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {advice.note && (
        <p className="cx-dlg-field__help" style={{ margin: 0 }}>
          {advice.note}
        </p>
      )}
      {advice.modelsNote && (
        <div className="cx-notice cx-notice--warn">
          <div className="cx-notice__body">
            <span className="cx-notice__text">{advice.modelsNote}</span>
          </div>
        </div>
      )}

      {(advice.advice || []).map((a, i) => (
        <div key={i} className="cx-dlg-box cx-qm-advice__item">
          <div className="cx-qm-advice__head">
            <span className={`cx-badge cx-badge--sm ${tone[a.confidence] || ''}`}>{confidenceLabel(a.confidence)}</span>
            <span className="cx-dlg-strong">{a.title}</span>
            <span className="cx-qm-advice__where">
              {t('queryMonitor.fixIn', { defaultValue: 'fix it in' })}: <span className="cx-dlg-mono">{a.where}</span>
            </span>
          </div>
          <div className="cx-qm-advice__body">
            <p className="cx-dlg-text" style={{ color: 'var(--apb-heading)' }}>
              {a.finding}
            </p>
            <p className="cx-dlg-field__help" style={{ margin: 0 }}>
              {a.why}
            </p>
            <p className="cx-dlg-text">{a.action}</p>
            {a.statement && <pre className="cx-dlg-pre">{a.statement}</pre>}
            {a.kind === 'INDEX' && a.statement && models.length > 0 && (
              <div className="cx-dlg-actions">
                <ListTree size={14} aria-hidden="true" style={{ color: 'var(--apb-muted)' }} />
                <select
                  value={model}
                  onChange={e => setModel(e.target.value)}
                  className="cx-dlg-input"
                  style={{ width: 'auto', maxWidth: 340 }}
                  aria-label={t('queryMonitor.intoModel', { defaultValue: 'into which model…' })}
                >
                  <option value="">{t('queryMonitor.intoModel', { defaultValue: 'into which model…' })}</option>
                  {models.map(m => (
                    <option key={m.uuid} value={m.uuid}>
                      {m.name} ({m.dataSource} / {m.schema})
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => onAdopt(a.statement, a.finding, model)} disabled={!model} className="cx-btn cx-btn--primary">
                  {t('queryMonitor.adopt', { defaultValue: 'Take the recommendation' })} <ArrowRight size={12} aria-hidden="true" />
                </button>
                <span className="cx-dlg-field__help">{t('queryMonitor.adoptHint', { defaultValue: 'changes the description only - a plan follows' })}</span>
              </div>
            )}
            <details className="cx-qm-advice__evidence">
              <summary>{t('queryMonitor.basedOn', { defaultValue: 'what this is based on' })}</summary>
              <pre className="cx-dlg-pre" style={{ marginTop: 6 }}>
                {a.node}
                {'\n'}
                {JSON.stringify(a.evidence, null, 2)}
              </pre>
            </details>
          </div>
        </div>
      ))}

      {Array.isArray(advice.planText) && advice.planText.length > 0 && (
        <details className="cx-qm-advice__evidence" open={(advice.advice || []).length === 0}>
          <summary>{t('queryMonitor.planText', { defaultValue: 'Plan' })}</summary>
          <pre className="cx-dlg-pre" data-testid="qm-plan-text" style={{ marginTop: 6, whiteSpace: 'pre', wordBreak: 'normal', maxHeight: 420 }}>
            {advice.planText.join('\n')}
          </pre>
        </details>
      )}
    </section>
  );
}
