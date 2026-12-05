import type { TFunc } from '../../../../../utils/translateFunction';
import { toSqlExpression } from '../../utils/timeExpression';
import { FilterTag } from '../../shared/types';
import { filterTypeSymbol } from './filterTypeSymbol';

const DATE_FORMAT = { day: "2-digit" as const, month: "2-digit" as const, year: "numeric" as const };
const DATE_TIME_FORMAT = { ...DATE_FORMAT, hour: "2-digit" as const, minute: "2-digit" as const };

const isDateType = (type: string) => type === 'date' || type === 'datetime' || type === 'timestamp';

/** Chip text for an active filter: operator symbol plus the value formatted for the locale. */
export const formatFilterTagValue = (filter: FilterTag, t: TFunc, locale: string | undefined): string => {
  const { type, value, filterType } = filter;

  if (value === null || value === undefined) {
    return t('filter.emptyValue', { defaultValue: 'Empty' });
  }

  // Relative timestamp configurations show their SQL expressions.
  if (type === 'timestamp' && typeof value === 'object' && value.type === 'relative') {
    const fromSql = toSqlExpression(value.from);
    const toSql = toSqlExpression(value.to);
    return `${fromSql} <> ${toSql}`;
  }

  if (filterType === 'inRange' && typeof value === 'object') {
    const fromValue = value.from;
    const toValue = value.to;

    if (fromValue && toValue) {
      if (isDateType(type)) {
        const fromDate = new Date(fromValue);
        const toDate = new Date(toValue);
        const dateFormat = type === 'date' ? DATE_FORMAT : DATE_TIME_FORMAT;
        return `${fromDate.toLocaleDateString(locale, dateFormat)} <> ${toDate.toLocaleDateString(locale, dateFormat)}`;
      }
      return `${fromValue} <> ${toValue}`;
    } else if (fromValue) {
      return `> ${fromValue}`;
    } else if (toValue) {
      return `< ${toValue}`;
    }
  }

  if (isDateType(type)) {
    const options = type === 'date' ? DATE_FORMAT : DATE_TIME_FORMAT;
    if (value instanceof Date) {
      return `${filterTypeSymbol(filterType)} ${value.toLocaleDateString(locale, options)}`;
    }

    try {
      if (typeof value === 'string') {
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          return `${filterTypeSymbol(filterType)} ${date.toLocaleDateString(locale, options)}`;
        }
      }
    } catch (e) {
      console.error("Error formatting date:", e);
    }
  }

  if (type === 'number' && typeof value !== 'object') {
    try {
      const num = Number(value);
      if (!isNaN(num)) {
        return `${filterTypeSymbol(filterType)} ${num.toLocaleString(locale)}`;
      }
    } catch (e) {
      console.error("Error formatting number:", e);
    }
  }

  return `${filterTypeSymbol(filterType)} ${value}`;
};
