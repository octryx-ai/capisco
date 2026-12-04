import type { TableRow } from '../../../types';

/** Every formatting block gets the row's formatting and a merge-writer for it. */
export interface FormattingBlockProps {
  formatting: TableRow['formatting'];
  onUpdate: (updates: Record<string, unknown>) => void;
}
