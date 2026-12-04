import { wrapSql, appendToSql } from '../../../utils/sqlWrap';

/** An integer >= 0 for LIMIT/OFFSET - these appear literally in the query. */
const integer = (value: number, minimum: number): number => {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number >= minimum ? number : minimum;
};

/**
 * @param pageSize how many rows the page SHOWS - the offset counts in these @param fetchSize how many rows
 * are FETCHED. One more than shown: that extra row says whether a further page follows, which is what the
 * pager needs when no total was measured.
 */
const wrapForPage = (
  baseQuery: string,
  condition: string,
  ordering: string,
  pageSize: number,
  page: number,
  fetchSize: number
): string => {
  const size = integer(pageSize, 1);
  // The clauses are joined with spaces: they are built HERE and contain no
  // comments. A line break is only needed at the boundary to the foreign
  // query, and wrapSql/appendToSql adds that.
  const clauses = [
    condition ? `WHERE ${condition}` : '',
    ordering ? `ORDER BY ${ordering}` : '',
    `LIMIT ${integer(fetchSize, 1)} OFFSET ${integer(page, 0) * size}`
  ].filter(Boolean);
  return appendToSql(wrapSql(baseQuery, '__sp'), clauses.join(' '));
};

const wrapForCount = (baseQuery: string, condition: string, cap: number | null): string => {
  const where = condition ? `WHERE ${condition}` : '';
  if (cap === null) {
    return appendToSql(wrapSql(baseQuery, '__sp_count', 'COUNT(*) AS __total'), where);
  }
  // Counting stops after cap + 1 rows: a query that can stream (an index scan
  // under a LIMIT) is done after those, instead of producing millions of rows
  // for a figure nobody reads past "more than ten thousand". The extra row
  // says whether the cap was reached.
  return wrapSql(
    appendToSql(wrapSql(baseQuery, '__sp_count', '1'), [where, `LIMIT ${integer(cap, 1) + 1}`].filter(Boolean).join(' ')),
    '__sp_capped',
    'COUNT(*) AS __total'
  );
};

export { integer, wrapForPage, wrapForCount };
