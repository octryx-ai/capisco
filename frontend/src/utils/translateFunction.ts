/**
 * The translation function components and helpers receive: i18next's t (any namespace or key prefix) fits it, and so
 * does a plain (key, options?) => string stand-in. Overloads, not an optional options parameter, because i18next's
 * TFunction is only assignable to signatures whose parameters are all required.
 */
export interface TFunc {
  (key: string): string;
  (key: string, options: Record<string, unknown>): string;
  (key: string, defaultValue: string): string;
  (key: string, defaultValue: string, options: Record<string, unknown>): string;
}
