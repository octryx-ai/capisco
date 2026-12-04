export interface DelimitedColumn {
  name: string;
  label?: string;
}

/**
 * Splits a single field value into a table. This widget gets no record of its own but ONE value from the
 * selected row - for instance the result of a check - and splits it: rows by lineSeparator, columns by
 * fieldSeparator.
 */
export const parseDelimited = (
  value: string | undefined | null,
  lineSeparator: string,
  fieldSeparator: string,
  columns: DelimitedColumn[]
): Record<string, string>[] => {
  if (!value || !value.trim() || columns.length === 0) return [];
  const lineSep = lineSeparator || '|';
  const fieldSep = fieldSeparator || ';';

  return value
    .split(lineSep)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const fields = line.split(fieldSep);
      const row: Record<string, string> = {};
      columns.forEach((column, index) => {
        row[column.name] = (fields[index] ?? '').trim();
      });
      return row;
    });
};
