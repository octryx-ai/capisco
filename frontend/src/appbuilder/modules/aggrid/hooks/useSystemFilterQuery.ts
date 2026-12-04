import { useCallback } from 'react';
import { toSqlExpression } from '../utils/timeExpression';
import { ColumnConfig, FilterTag } from '../shared/types';
import { wrapSql, appendToSql } from '../../../utils/sqlWrap';

interface UseSystemFilterQueryOptions {
  getColumnConfigs: () => Record<string, ColumnConfig>;
  columnDataTypes: Record<string, string>;
  getEffectiveFilters: () => any[];
  activeFilters: FilterTag[];
  getValidColumns: () => string[];
}

export function useSystemFilterQuery({
  getColumnConfigs,
  columnDataTypes,
  getEffectiveFilters,
  activeFilters,
  getValidColumns,
}: UseSystemFilterQueryOptions) {
  const quoteValue = useCallback((column: string, raw: any): string => {
    const configs = getColumnConfigs();
    const config = configs[column] as ColumnConfig | undefined;
    const type = String(config?.format ?? config?.dataType ?? columnDataTypes[column] ?? 'string');
    if (raw == null) return 'NULL';

    // Let safe time expressions through BEFORE the type check: they are meant as SQL expressions for EVERY
    // ColumnType. Otherwise dataType "number" (epoch display of a timestamp), say, turns "NOW() - INTERVAL
    // '7 days'" into Number(...)
    const timeExpressionEarly = /^\s*(NOW\(\)|CURRENT_DATE|CURRENT_TIMESTAMP)(\s*[+-]\s*INTERVAL\s+'[0-9]+ ?[a-z]+')*\s*$/i;
    if (timeExpressionEarly.test(String(raw))) {
      return String(raw).trim();
    }

    if (type === 'number') {
      const num = Number(raw);
      return Number.isFinite(num) ? String(num) : 'NULL';
    }

    if (type === 'boolean') {
      const value = String(raw).toLowerCase();
      return value === 'true' || value === '1' || value === 'yes' ? 'TRUE' : 'FALSE';
    }

    // Time expressions such as "NOW() - INTERVAL '6 months'" or
    // "CURRENT_DATE + INTERVAL '1 day'" may pass through unquoted - quoted as
    // a literal they would produce "timestamp = 'NOW()...'" and the query
    // fails with a 500. Only this narrow, safe form is allowed.
    const timeExpression = /^\s*(NOW\(\)|CURRENT_DATE|CURRENT_TIMESTAMP)(\s*[+-]\s*INTERVAL\s+'[0-9]+ ?[a-z]+')*\s*$/i;
    if (timeExpression.test(String(raw))) {
      return String(raw).trim();
    }

    const value = String(raw).replace(/'/g, "''");
    return `'${value}'`;
  }, [getColumnConfigs, columnDataTypes]);

  const buildWhereFromFilters = useCallback((): string => {
    const standardFilters = getEffectiveFilters().filter((filter: any) => (
      filter?.enabled !== false &&
      filter?.column &&
      filter?.value != null &&
      String(filter.value).trim() !== ''
    ));

    const systemFilters = activeFilters.filter(filter => (
      filter?.source === 'system' &&
      filter?.active !== false &&
      filter?.column &&
      filter?.value != null &&
      String(filter.value).trim() !== '' &&
      !(filter as any).sqlExpression
    ));

    const allFilters = [...standardFilters, ...systemFilters];
    if (allFilters.length === 0) {
      return '';
    }

    const configuredColumns = Object.keys(getColumnConfigs());
    const currentColumns = getValidColumns();
    const validColumns = new Set(currentColumns.length ? currentColumns : configuredColumns);

    const parts: string[] = [];
    for (const filter of allFilters) {
      const column = String(filter.column);
      const op = String(filter.operator || 'equals');
      const val = filter.value;
      const isSystem = systemFilters.some(sf => sf.column === column);
      if (!isSystem && !validColumns.has(column)) {
        continue;
      }

      if (typeof val === 'object' && val?.type === 'sql_expression') {
        const operator = op === 'equals' ? '=' : op;
        parts.push(`${column} ${operator} ${val.expression}`);
        continue;
      }

      // Relative period ("the last 6 months up to today"). Without this branch the value object ended up in
      // quoteValue and the timestamp stood raw in the SQL: Postgres read 2026-08-16T18:00:00 as a number
      // and stopped with 'trailing junk after numeric literal'.
      if (typeof val === 'object' && val?.type === 'relative') {
        parts.push(`${column} BETWEEN ${toSqlExpression(val.from)} AND ${toSqlExpression(val.to)}`);
        continue;
      }

      switch (op) {
        case 'equals':
          parts.push(`${column} = ${quoteValue(column, val)}`);
          break;
        case 'not_equals':
          parts.push(`${column} <> ${quoteValue(column, val)}`);
          break;
        case 'greater_than':
          parts.push(`${column} > ${quoteValue(column, val)}`);
          break;
        case 'less_than':
          parts.push(`${column} < ${quoteValue(column, val)}`);
          break;
        case 'contains':
          parts.push(`${column} ILIKE '%' || ${quoteValue(column, val)} || '%'`);
          break;
        case 'starts_with':
          parts.push(`${column} ILIKE ${quoteValue(column, val)} || '%'`);
          break;
        case 'ends_with':
          parts.push(`${column} ILIKE '%' || ${quoteValue(column, val)}`);
          break;
        case 'in_list': {
          const items = String(val || '')
            .split(',')
            .map(item => item.trim())
            .filter(Boolean)
            .map(item => quoteValue(column, item));
          if (items.length > 0) {
            parts.push(`${column} IN (${items.join(', ')})`);
          }
          break;
        }
        case 'between': {
          if (typeof val === 'object' && val?.type === 'relative') {
            const toExpression = (config: any): string => {
              switch (config.type) {
                case 'Fixed':
                  return config.value;
                case 'Now':
                  return 'NOW()';
                case 'Today':
                  return 'CURRENT_DATE';
                case 'Yesterday':
                  return "CURRENT_DATE - INTERVAL '1 day'";
                case 'Tomorrow':
                  return "CURRENT_DATE + INTERVAL '1 day'";
                case 'Last': {
                  const unit = config.unit === 'weeks' ? 'days' : config.unit;
                  const amount = config.unit === 'weeks' ? config.amount * 7 : config.amount;
                  return `NOW() - INTERVAL '${amount} ${unit}'`;
                }
                case 'Next': {
                  const unit = config.unit === 'weeks' ? 'days' : config.unit;
                  const amount = config.unit === 'weeks' ? config.amount * 7 : config.amount;
                  return `NOW() + INTERVAL '${amount} ${unit}'`;
                }
                default:
                  return 'NOW()';
              }
            };
            const fromSql = toExpression(val.from);
            const toSql = toExpression(val.to);
            parts.push(`${column} BETWEEN ${fromSql} AND ${toSql}`);
            break;
          }

          if (typeof val === 'object' && val?.from != null && val?.to != null) {
            const fromQuoted = quoteValue(column, val.from);
            const toQuoted = quoteValue(column, val.to);
            parts.push(`${column} BETWEEN ${fromQuoted} AND ${toQuoted}`);
            break;
          }

          if (String(val).includes('..')) {
            const [from, to] = String(val).split('..');
            const fromQuoted = quoteValue(column, from);
            const toQuoted = quoteValue(column, to);
            parts.push(`${column} BETWEEN ${fromQuoted} AND ${toQuoted}`);
            break;
          }

          if (filter.valueFrom != null || filter.valueTo != null) {
            const fromQuoted = quoteValue(column, filter.valueFrom ?? filter.value);
            const toQuoted = quoteValue(column, filter.valueTo ?? filter.value);
            parts.push(`${column} BETWEEN ${fromQuoted} AND ${toQuoted}`);
          }
          break;
        }
        default:
          parts.push(`${column} = ${quoteValue(column, val)}`);
      }
    }

    return parts.join(' AND ');
  }, [
    getEffectiveFilters,
    activeFilters,
    quoteValue,
    getColumnConfigs,
    getValidColumns
  ]);

  const applyFiltersToQuery = useCallback((originalQuery: string): string => {
    const whereClause = buildWhereFromFilters();
    if (!whereClause) {
      return originalQuery?.trim() || '';
    }

    // Wrapping and appending both go through wrapSql: the bracket and the
    // WHERE have to sit on lines of their own, otherwise a line comment at the
    // end of the base query swallows them.
    return appendToSql(wrapSql(originalQuery, 'base'), `WHERE ${whereClause}`);
  }, [buildWhereFromFilters]);

  return {
    applyFiltersToQuery,
    quoteValue,
    buildWhereFromFilters,
  };
}
