import React from 'react';
import { useTranslation } from 'react-i18next';
import { isMissing, percent, provenanceLine } from './ontologyDraft';
import type { Provenance, SuggestionStatus } from './ontologyTypes';

/** The status of an element with its score; the provenance is its tooltip. */
export const SuggestionBadge: React.FC<{ status: SuggestionStatus; provenance?: Provenance | null }> = ({ status, provenance }) => {
  const { t } = useTranslation();
  const label =
    status === 'ACCEPTED'
      ? t('ontology.status.accepted', { defaultValue: 'Accepted' })
      : status === 'REJECTED'
        ? t('ontology.status.rejected', { defaultValue: 'Rejected' })
        : t('ontology.status.suggested', { defaultValue: 'Suggested' });
  return (
    <span className="ont-badges" title={provenanceLine(provenance)}>
      <span className={`ont-badge ont-badge--${status.toLowerCase()}`}>{label}</span>
      {provenance && provenance.score > 0 && <span className="ont-score">{percent(provenance.score)}</span>}
      {isMissing(provenance) && <span className="ont-badge ont-badge--missing">{t('ontology.status.missing', { defaultValue: 'Not in source' })}</span>}
    </span>
  );
};

interface DecisionButtonsProps {
  status: SuggestionStatus;
  disabled: boolean;
  onDecide: (decision: SuggestionStatus) => void;
}

/** Accept, reject, or reopen an element. */
export const DecisionButtons: React.FC<DecisionButtonsProps> = ({ status, disabled, onDecide }) => {
  const { t } = useTranslation();
  return (
    <span className="ont-decisions">
      {status !== 'ACCEPTED' && (
        <button type="button" className="btn-primary ont-small" disabled={disabled} onClick={() => onDecide('ACCEPTED')}>
          {t('ontology.accept', { defaultValue: 'Accept' })}
        </button>
      )}
      {status !== 'REJECTED' && (
        <button type="button" className="btn-outline ont-small" disabled={disabled} onClick={() => onDecide('REJECTED')}>
          {t('ontology.reject', { defaultValue: 'Reject' })}
        </button>
      )}
      {status !== 'SUGGESTED' && (
        <button type="button" className="btn-ghost ont-small" disabled={disabled} onClick={() => onDecide('SUGGESTED')}>
          {t('ontology.reopen', { defaultValue: 'Reopen' })}
        </button>
      )}
    </span>
  );
};
