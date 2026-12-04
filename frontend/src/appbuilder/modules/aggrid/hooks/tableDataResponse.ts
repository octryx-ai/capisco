/** An error from the server, with its status - that decides the fallback. */
class ServerError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errorKey?: string,
    public readonly kind?: string,
    public readonly sqlState?: string
  ) {
    super(message);
  }
}

/**
 * Turn a failed response into an error that says WHAT went wrong. The backend already does the hard part:
 * on a 422 it answers with {error, errorKey, kind, identifier, sqlState}, so a missing table comes back as
 * 'The query refers to a table or view that does not exist: "orders_daily".'
 */
const serverError = async (response: Response): Promise<ServerError> => {
  let text = '';
  try {
    text = await response.text();
  } catch {
    /* body already consumed or empty */
  }
  let message = '';
  let errorKey: string | undefined;
  let kind: string | undefined;
  let sqlState: string | undefined;
  try {
    const parsed = JSON.parse(text);
    message = parsed?.error || parsed?.message || '';
    errorKey = parsed?.errorKey;
    kind = parsed?.kind || parsed?.code;
    sqlState = parsed?.sqlState;
  } catch {
    message = text.trim(); // older paths answer in plain text
  }
  return new ServerError(response.status, message || `Server returned status: ${response.status}`, errorKey, kind, sqlState);
};

const readTotal = (rows: any[]): number | null => {
  const first = Array.isArray(rows) ? rows[0] : null;
  if (!first || typeof first !== 'object') return null;
  const key = Object.keys(first).find(k => k.toLowerCase() === '__total' || k.toLowerCase() === 'count');
  const value = key ? Number(first[key]) : NaN;
  return Number.isFinite(value) ? value : null;
};

interface TableDataResponse {
  rows: any[];
  columns?: string[];
  hasMore?: boolean;
}

/** Result metadata describes SELECT aliases, not the underlying table/config. */
const readResultColumns = (metadata: unknown, rows: any[]): string[] | undefined => {
  if (Array.isArray(metadata)) {
    const names = metadata
      .map(column => (typeof column === 'string' ? column : column?.name))
      .filter((name): name is string => typeof name === 'string' && name.length > 0);
    if (names.length > 0) return names;
  }
  const first = rows[0];
  return first && typeof first === 'object' && !Array.isArray(first) ? Object.keys(first) : undefined;
};

export { ServerError, serverError, readTotal, readResultColumns };
export type { TableDataResponse };
