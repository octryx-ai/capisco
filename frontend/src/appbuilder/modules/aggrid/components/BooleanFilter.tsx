import React, { useCallback } from 'react';
import type { CustomFilterProps } from 'ag-grid-react';
import { useGridFilter } from 'ag-grid-react';
import type { DoesFilterPassParams } from 'ag-grid-community';
import { translate } from '../../../utils/translate';

/**
 * Yes/no filter for boolean columns on the Community grid (the Set filter is
 * Enterprise-only). The model has the Set filter's shape - {filterType: 'set',
 * values} - so server-side filtering (utils/filterModel.ts) and saved filter
 * sets keep working unchanged.
 */
export type BooleanChoice = 'all' | 'yes' | 'no' | 'empty';

export interface BooleanFilterModel { filterType: 'set'; values: (string | null)[] }

export const booleanOf = (value: unknown): boolean | null => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'true' || text === '1' || text === 'yes') return true;
  if (text === 'false' || text === '0' || text === 'no') return false;
  return null;
};

export const modelFor = (choice: BooleanChoice): BooleanFilterModel | null =>
  choice === 'yes' ? { filterType: 'set', values: ['true'] }
    : choice === 'no' ? { filterType: 'set', values: ['false'] }
      : choice === 'empty' ? { filterType: 'set', values: [null] } : null;

export const choiceOf = (model: BooleanFilterModel | null | undefined): BooleanChoice => {
  const values = Array.isArray(model?.values) ? model!.values : null;
  if (!values || values.length !== 1) return 'all';
  if (values[0] === null) return 'empty';
  const value = booleanOf(values[0]);
  return value === true ? 'yes' : value === false ? 'no' : 'all';
};

export const passes = (model: BooleanFilterModel | null | undefined, cell: unknown): boolean => {
  const choice = choiceOf(model);
  if (choice === 'all') return true;
  const value = booleanOf(cell);
  return choice === 'yes' ? value === true : choice === 'no' ? value === false : value === null;
};

export const BooleanFilter: React.FC<CustomFilterProps<any, any, BooleanFilterModel>> = ({ model, onModelChange, getValue }) => {
  const doesFilterPass = useCallback(
    (params: DoesFilterPassParams) => passes(model, getValue(params.node)),
    [model, getValue]
  );
  useGridFilter({ doesFilterPass });
  const current = choiceOf(model);
  const options: [BooleanChoice, string][] = [
    ['all', translate('widget.all', 'All')],
    ['yes', translate('widget.yes', 'Yes')],
    ['no', translate('widget.no', 'No')],
    ['empty', translate('widget.empty', 'Empty')]
  ];
  return (
    <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, minWidth: 140 }}>
      {options.map(([choice, label]) => (
        <label key={choice} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input type="radio" checked={current === choice} onChange={() => onModelChange(modelFor(choice))} />
          {label}
        </label>
      ))}
    </div>
  );
};
