import i18next from 'i18next';

export const getBackendUrl = (): string => {
  // Keep in sync with AuthContext default
  return (process.env.REACT_APP_BACKEND_URL as string) || 'http://localhost:8081';
};

/**
 * The return type is deliberately Record and not HeadersInit: the function
 * always returns a plain object, whereas HeadersInit also allows Headers and
 * lists of pairs. axios only takes the object - with the wider type every
 * axios call failed the type check.
 */
export const getAuthHeaders = (includeContentType: boolean = true): Record<string, string> => {
  const headers: Record<string, string> = {};
  const storedToken = localStorage.getItem('auth_token');
  if (storedToken) {
    headers['Authorization'] = storedToken.startsWith('Bearer ')
      ? storedToken
      : `Bearer ${storedToken}`;
  }
  if (includeContentType) headers['Content-Type'] = 'application/json';
  // Texts the server writes (provider labels, number formats) follow the language chosen in the UI,
  // not the browser's: without this an English UI in a French browser got French rows.
  const language = i18next.resolvedLanguage || i18next.language;
  if (language && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/.test(language)) headers['Accept-Language'] = language;
  return headers;
};
