/** Short symbol for an AG Grid filter type, shown in filter chips and lists. */
export const filterTypeSymbol = (filterType?: string): string => {
  if (!filterType) return '';

  switch (filterType) {
    case 'equals': return '=';
    case 'notEqual': return '≠';
    case 'contains': return '∋';
    case 'startsWith': return '↱';
    case 'endsWith': return '↰';
    case 'greaterThan': return '>';
    case 'lessThan': return '<';
    case 'inRange': return '<>';
    default: return filterType;
  }
};
