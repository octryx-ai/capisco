import type { Aggregate } from '../../../chartquery/types';
import { AGGREGATES } from '../../../chartquery/types';

/**
 * Helpers of the metric form: writing an expression in the dataset metric grammar by clicks. The server parses and checks; nothing here decides whether
 * an expression is valid.
 */

export interface Edit {
  text: string;
  /** caret after the edit */
  caret: number;
}

/** Inserts `snippet` over the selection; `caretOffset` places the caret inside the snippet (default: after it). */
export const insertAt = (text: string, start: number, end: number, snippet: string, caretOffset?: number): Edit => {
  const from = Math.max(0, Math.min(start, text.length));
  const to = Math.max(from, Math.min(end, text.length));
  const before = text.slice(0, from);
  const after = text.slice(to);
  // keep words apart: "count(*)" + "cancellations" becomes "count(*) cancellations" only where two names would run together
  const needsSpaceBefore = /[A-Za-z0-9_)]$/.test(before) && /^[A-Za-z0-9_(]/.test(snippet);
  const needsSpaceAfter = /[A-Za-z0-9_)]$/.test(snippet) && /^[A-Za-z0-9_(]/.test(after);
  const lead = needsSpaceBefore ? ' ' : '';
  const trail = needsSpaceAfter ? ' ' : '';
  const inserted = lead + snippet + trail;
  return { text: before + inserted + after, caret: before.length + lead.length + (caretOffset ?? snippet.length) };
};

/**
 * An aggregate around the selection: with a field selected `sum(amount)`, otherwise `sum()` with the caret inside
 * (count with nothing selected becomes `count(*)`).
 */
export const wrapAggregate = (text: string, start: number, end: number, agg: Aggregate): Edit => {
  const selected = text.slice(start, end).trim();
  if (selected) return insertAt(text, start, end, `${agg}(${selected})`);
  if (agg === 'count') return insertAt(text, start, end, 'count(*)');
  return insertAt(text, start, end, `${agg}()`, agg.length + 1);
};

/** Ready-made shapes; `{field}` / `{metric}` are filled from the dataset where it has one of the kind. */
export interface Example {
  id: string;
  text: string;
  /** default English hint, translated by key chartBuilder.semantics.example.<id> */
  hint: string;
}

export const examples = (opts: { textField?: string; numberField?: string; metrics?: string[] }): Example[] => {
  const text = opts.textField || 'zone';
  const num = opts.numberField || 'amount_eur';
  const [a, b] = opts.metrics && opts.metrics.length >= 2 ? opts.metrics : ['cancellations', 'purchases'];
  return [
    { id: 'rows', text: 'count(*)', hint: 'Number of rows' },
    { id: 'conditional', text: `count(*, ${text} = 'cancel')`, hint: 'Rows that meet a condition' },
    { id: 'ratio', text: `${a} / ${b}`, hint: 'One metric divided by another (null when the divisor is 0)' },
    { id: 'sum', text: `sum(${num})`, hint: 'Sum of a number field' },
    { id: 'in', text: `count(*, ${text} in ('cancel', 'review'))`, hint: 'Rows with one of several values' },
    { id: 'distinct', text: `count_distinct(${text}, ${num} > 100)`, hint: 'Distinct values under a condition' }
  ];
};

export const OPERATORS = ['+', '-', '*', '/', '(', ')', ','] as const;
export const CONDITION_WORDS = ['=', '!=', '>', '<', 'in', 'is null', 'and', 'or', 'not'] as const;
export { AGGREGATES };

/** A suggested name from a label: "Cancellation rate" -> cancellation_rate (letters, digits and _, starting with a letter). */
export const nameFromLabel = (label: string): string => {
  const plain = label
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const name = /^[a-z]/.test(plain) ? plain : plain ? `m_${plain}` : '';
  return name.slice(0, 60);
};

/** Formats the form offers (free text stays possible: decimal:3, currency:USD …). */
export const FORMAT_SUGGESTIONS = ['integer', 'decimal:2', 'percent', 'percent:1', 'compact', 'currency:USD', 'currency:EUR', 'duration:ms', 'duration:s'];
