/**
 * Turns a failed response into an error with the backend's explanation (e.g. a missing table) instead of a status code.
 * One shared function for all widgets: `if (!resp.ok) throw await serverError(resp)`.
 */
export class ServerError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errorKey?: string
  ) {
    super(message);
    this.name = 'ServerError';
  }
}

/**
 * Read the body and build the error. Never throws on its own - a body that is
 * empty, already consumed or not JSON still has to produce a usable error.
 */
export const serverError = async (response: Response): Promise<ServerError> => {
  let text = '';
  try {
    text = await response.text();
  } catch {
    /* body already consumed, or none at all */
  }
  let message = '';
  let errorKey: string | undefined;
  try {
    const parsed = JSON.parse(text);
    message = parsed?.error || parsed?.message || '';
    errorKey = parsed?.errorKey;
  } catch {
    message = text.trim();          // older paths answer in plain text
  }
  return new ServerError(
    response.status,
    message || `Status ${response.status}`,
    errorKey
  );
};
