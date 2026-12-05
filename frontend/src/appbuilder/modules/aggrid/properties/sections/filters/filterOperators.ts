import type { TFunc } from '../../../../../../utils/translateFunction';

/** The operators an author sees for a column type - only used to name a stored operator. */
export function operatorsForType(columnType: string, t: TFunc): Array<{ value: string; label: string }> {
  switch (columnType) {
    case 'number':
      return [
        { value: 'equals', label: t('props.filterOp.equals', { defaultValue: 'Is equal to' }) },
        { value: 'not_equals', label: t('props.filterOp.notEquals', { defaultValue: 'Is not equal to' }) },
        { value: 'greater_than', label: t('props.filterOp.greaterThan', { defaultValue: 'Greater than' }) },
        { value: 'less_than', label: t('props.filterOp.lessThan', { defaultValue: 'Less than' }) },
        { value: 'between', label: t('props.filterOp.between', { defaultValue: 'Between' }) },
        { value: 'in_list', label: t('props.filterOp.inList', { defaultValue: 'In list' }) }
      ];
    case 'date':
    case 'datetime':
    case 'timestamp':
      return [
        { value: 'equals', label: t('props.filterOp.equals', { defaultValue: 'Is equal to' }) },
        { value: 'not_equals', label: t('props.filterOp.notEquals', { defaultValue: 'Is not equal to' }) },
        { value: 'after', label: t('props.filterOp.after', { defaultValue: 'After' }) },
        { value: 'before', label: t('props.filterOp.before', { defaultValue: 'Before' }) },
        { value: 'between', label: t('props.filterOp.betweenFromTo', { defaultValue: 'Between (from/to)' }) },
        // Templates only, without values
        { value: 'relative_last_15m', label: t('props.filterOp.last15Minutes', { defaultValue: 'Last 15 minutes (template)' }) },
        { value: 'relative_last_30m', label: t('props.filterOp.last30Minutes', { defaultValue: 'Last 30 minutes (template)' }) },
        { value: 'relative_last_1h', label: t('props.filterOp.lastHour', { defaultValue: 'Last hour (template)' }) },
        { value: 'relative_last_24h', label: t('props.filterOp.last24Hours', { defaultValue: 'Last 24 hours (template)' }) },
        { value: 'today', label: t('props.filterOp.todayTemplate', { defaultValue: 'Today (template)' }) },
        { value: 'yesterday', label: t('props.filterOp.yesterdayTemplate', { defaultValue: 'Yesterday (template)' }) },
        { value: 'this_week', label: t('props.filterOp.thisWeekTemplate', { defaultValue: 'This week (template)' }) },
        { value: 'last_week', label: t('props.filterOp.lastWeekTemplate', { defaultValue: 'Last week (template)' }) },
        { value: 'this_month', label: t('props.filterOp.thisMonthTemplate', { defaultValue: 'This month (template)' }) },
        { value: 'last_month', label: t('props.filterOp.lastMonthTemplate', { defaultValue: 'Last month (template)' }) }
      ];
    case 'boolean':
      return [
        { value: 'equals', label: t('props.filterOp.is', { defaultValue: 'Is' }) },
        { value: 'not_equals', label: t('props.filterOp.isNot', { defaultValue: 'Is not' }) }
      ];
    default:
      return [
        { value: 'equals', label: t('props.filterOp.equals', { defaultValue: 'Is equal to' }) },
        { value: 'not_equals', label: t('props.filterOp.notEquals', { defaultValue: 'Is not equal to' }) },
        { value: 'contains', label: t('props.filterOp.contains', { defaultValue: 'Contains' }) },
        { value: 'not_contains', label: t('props.filterOp.notContains', { defaultValue: 'Does not contain' }) },
        { value: 'starts_with', label: t('props.filterOp.startsWith', { defaultValue: 'Starts with' }) },
        { value: 'ends_with', label: t('props.filterOp.endsWith', { defaultValue: 'Ends with' }) },
        { value: 'in_list', label: t('props.filterOp.inList', { defaultValue: 'In list' }) },
        { value: 'is_empty', label: t('props.filterOp.isEmpty', { defaultValue: 'Is empty' }) },
        { value: 'is_not_empty', label: t('props.filterOp.isNotEmpty', { defaultValue: 'Is not empty' }) }
      ];
  }
}

/** Parses a stored JSON list; anything else counts as empty (as before). */
export function readList<V = any>(raw: unknown): V[] {
  try {
    if (raw) return JSON.parse(raw as string);
  } catch (e) {
    console.error('Error parsing filters:', e);
  }
  return [];
}
