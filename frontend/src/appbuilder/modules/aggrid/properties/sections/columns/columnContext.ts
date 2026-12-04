import type { ColumnConfig } from '../../../shared/types';
import type { ColumnConfigs } from './columnConfigStore';

/** What every part of one column's settings needs: the column, its config and how to change it. */
export interface ColumnContext {
  componentId: string;
  column: string;
  /** The stored config of this column ({ field } while it has none). */
  config: ColumnConfig;
  configs: ColumnConfigs;
  /** Detected or configured type: string, number, date, datetime, timestamp, boolean, ... */
  columnType: string;
  columnDataTypes: Record<string, string>;
  /** All columns of the grid (suggestions for currency fields etc.). */
  columns: string[];
  update: (updates: Partial<ColumnConfig>) => void;
}
