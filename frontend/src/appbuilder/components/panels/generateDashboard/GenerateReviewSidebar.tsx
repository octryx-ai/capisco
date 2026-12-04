import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, RefreshCw, XCircle } from 'lucide-react';
import type { GenerateCheck, GenerateProposeResponse } from '../../../services/generateDashboardService';
import { resolveI18n } from '../../../utils/textResolve';
import { CONFIDENCE_THRESHOLD } from './generateDashboardConstants';

interface GenerateReviewSidebarProps {
  proposal: GenerateProposeResponse | null;
  answers: Record<string, string>;
  checks: GenerateCheck[];
  proposing: boolean;
  onSelectAnswer: (questionId: string, value: string) => void;
  /** Picks an alternative for a decision and proposes again with it. */
  onPickAlternative: (decisionId: string, choice: string) => void;
  onPropose: () => void;
}

/** Left review column: clarifying questions, decisions with confidence and rationale, and page checks. */
export const GenerateReviewSidebar: React.FC<GenerateReviewSidebarProps> = ({
  proposal,
  answers,
  checks,
  proposing,
  onSelectAnswer,
  onPickAlternative,
  onPropose,
}) => {
  const { t } = useTranslation();
  return (
    <div className="ab-gen-sidebar">
      {!proposal ? (
        <div className="ab-gen-reason">
          {t('generate.emptySidebar', {
            defaultValue: 'Enter a description above and choose Propose. Every chosen dataset, column and widget will be listed here with its confidence.',
          })}
        </div>
      ) : (
        <>
          {/* Clarifying Questions (needsAnswers or unsupported hints) */}
          {Array.isArray(proposal.questions) && proposal.questions.length > 0 && (
            <div>
              <div className="ab-gen-sec-head">
                <span>{t('generate.questionsHeading', { defaultValue: 'Clarifying questions' })}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {proposal.questions.map((q, qIdx) => (
                  <div key={`${q.id}-${qIdx}`} className="ab-gen-question">
                    <p className="ab-gen-question-text">{q.text}</p>
                    {Array.isArray(q.options) && q.options.length > 0 && (
                      <div className="ab-gen-options" role="group" aria-label={q.text}>
                        {q.options.map((opt, oIdx) => {
                          const selected = answers[q.id] === opt.value;
                          return (
                            <button
                              key={`${opt.value}-${oIdx}`}
                              type="button"
                              className="ab-gen-option-btn"
                              data-selected={selected || undefined}
                              aria-pressed={selected}
                              onClick={() => onSelectAnswer(q.id, opt.value)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
                {proposal.status === 'needsAnswers' && (
                  <button
                    type="button"
                    className="ab-gen-btn ab-gen-btn-primary"
                    disabled={proposing}
                    onClick={onPropose}
                  >
                    <RefreshCw size={12} />
                    <span>{t('generate.updateProposal', { defaultValue: 'Update proposal' })}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Decisions with Confidence & Rationale */}
          <div>
            <div className="ab-gen-sec-head">
              <span>
                {t('generate.decisionsHeading', {
                  defaultValue: 'Decisions ({{count}})',
                  count: proposal.decisions?.length ?? 0,
                })}
              </span>
              {proposal.timings && (
                <span className="ab-gen-timings">
                  {proposal.timings.decideMs !== undefined ? `${proposal.timings.decideMs}ms` : ''}
                  {proposal.timings.composeMs !== undefined ? ` + ${proposal.timings.composeMs}ms` : ''}
                  {proposal.timings.checkMs !== undefined ? ` + ${proposal.timings.checkMs}ms` : ''}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(proposal.decisions ?? []).map((dec, decIdx) => {
                const low = dec.confidence < CONFIDENCE_THRESHOLD;
                const pct = Math.round(dec.confidence * 100);
                return (
                  <div
                    key={`${dec.id}-${decIdx}`}
                    className="ab-gen-decision"
                    data-low-confidence={low || undefined}
                  >
                    <div className="ab-gen-decision-top">
                      <span className="ab-gen-decision-label">{dec.label}</span>
                      <span className="ab-gen-conf-pill" data-low={low || undefined}>
                        {pct}%
                      </span>
                    </div>
                    <div className="ab-gen-choice-row">
                      <span className="ab-gen-choice-code">{dec.choiceLabel || dec.choice}</span>
                      {low && (
                        <span className="ab-gen-reason">
                          {t('generate.lowConfidenceHint', { defaultValue: 'Confirm choice' })}
                        </span>
                      )}
                    </div>
                    {dec.reason && <p className="ab-gen-reason">{dec.reason}</p>}
                    {Array.isArray(dec.alternatives) && dec.alternatives.length > 0 && (
                      <div className="ab-gen-alts">
                        {dec.alternatives.map((alt, aIdx) => {
                          const selected = answers[dec.id] === alt.choice;
                          return (
                            <button
                              key={`${alt.choice}-${aIdx}`}
                              type="button"
                              className="ab-gen-alt-btn"
                              data-selected={selected || undefined}
                              onClick={() => onPickAlternative(dec.id, alt.choice)}
                            >
                              {alt.choice} ({Math.round(alt.confidence * 100)}%)
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pre-flight Checks */}
          {checks.length > 0 && (
            <div>
              <div className="ab-gen-sec-head">
                <span>{t('generate.checksHeading', { defaultValue: 'Page checks' })}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {checks.map((chk, idx) => (
                  <div key={`${chk.text}-${idx}`} className="ab-gen-check" data-severity={chk.severity}>
                    {chk.severity === 'error' ? <XCircle size={13} /> : <AlertTriangle size={13} />}
                    <span>{resolveI18n(`t:${chk.text}`, t) || chk.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
