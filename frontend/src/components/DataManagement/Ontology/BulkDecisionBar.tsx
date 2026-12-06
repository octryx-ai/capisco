import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import type { ElementKind, SuggestionStatus } from './ontologyTypes';

interface BulkDecisionBarProps {
  kind: ElementKind;
  /** What the items are, in the plural ("types", "is-a links"). */
  noun: string;
  items: { key?: string | null; status: SuggestionStatus }[];
  busy: boolean;
  onDecideAll: (kind: ElementKind, keys: string[], decision: SuggestionStatus) => void;
}

/** Accept or reject every open suggestion of one kind at once. */
export const BulkDecisionBar: React.FC<BulkDecisionBarProps> = ({ kind, noun, items, busy, onDecideAll }) => {
  const { t } = useTranslation();
  const open = items.filter(i => i.status === 'SUGGESTED' && i.key).map(i => i.key as string);
  if (open.length === 0) return null;
  return (
    <span className="ont-bulk">
      <button type="button" className="btn-secondary ont-small" disabled={busy} onClick={() => onDecideAll(kind, open, 'ACCEPTED')}>
        <Check className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
        {t('ontology.bulk.accept', { defaultValue: 'Accept {{count}} {{noun}}', count: open.length, noun })}
      </button>
      <button type="button" className="btn-ghost ont-small" disabled={busy} onClick={() => onDecideAll(kind, open, 'REJECTED')}>
        <X className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
        {t('ontology.bulk.reject', { defaultValue: 'Reject {{count}}', count: open.length })}
      </button>
    </span>
  );
};
