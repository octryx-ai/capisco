import DOMPurify from 'dompurify';

/**
 * The one place where App Builder HTML is cleaned before it reaches innerHTML.
 * Values from rows, page parameters or queries are escaped when they are filled in; this cleaner is the second lock.
 */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

/** Text as HTML text: a value can never open a tag or leave an attribute. */
export const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"'`]/g, ch => ESCAPES[ch]);

/** http(s), mailto and tel, or a scheme-less address; everything else (javascript:, data:, vbscript:) is refused. */
const SAFE_URI = /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

const FORBIDDEN_TAGS = ['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'base', 'link', 'meta',
  'form', 'input', 'button', 'textarea', 'select', 'option', 'template', 'noscript'];

/* An own instance: the hooks must not change what other DOMPurify users keep. */
let purifier: ReturnType<typeof DOMPurify> | null = null;
const instance = () => {
  if (purifier) return purifier;
  purifier = DOMPurify(window);
  purifier.addHook('afterSanitizeAttributes', node => {
    // A link that opens elsewhere takes neither the opener nor the referrer along.
    if (node.nodeName === 'A' && node.getAttribute('target')) {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return purifier;
};

/** Cleans HTML for display: no scripts, no event handlers, no frames or forms, only safe URL schemes. */
export const sanitizeHtml = (html: string | null | undefined): string => {
  if (!html) return '';
  return instance().sanitize(String(html), {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: FORBIDDEN_TAGS,
    FORBID_ATTR: ['srcdoc', 'formaction', 'action'],
    ADD_ATTR: ['target'],
    ALLOWED_URI_REGEXP: SAFE_URI,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    ALLOW_DATA_ATTR: true
  }) as unknown as string;
};

/**
 * A navigation target that is safe to hand to window.location or window.open: http(s), mailto, tel or an address
 * relative to this application. Returns null for javascript:, data:, protocol-relative or otherwise foreign schemes.
 */
export const safeUrl = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  if (!url) return null;
  // Browsers drop tabs and newlines inside URLs ("java\tscript:"); the URL parser below does the same.
  let parsed: URL;
  try {
    parsed = new URL(url, window.location.href);
  } catch {
    return null;
  }
  if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) return null;
  return url;
};

/**
 * A path inside this application only ("/login", "/app/x?y=1"): no scheme, no other host, no "//" or "/\" prefix.
 * Used where a target may never leave the application, e.g. the page after sign-out.
 */
export const inAppPath = (raw: unknown, fallback: string): string => {
  if (typeof raw !== 'string') return fallback;
  const path = raw.trim();
  if (!/^\/(?![/\\])/.test(path) || /[\s\\]/.test(path)) return fallback;
  try {
    const parsed = new URL(path, window.location.origin);
    return parsed.origin === window.location.origin ? path : fallback;
  } catch {
    return fallback;
  }
};
