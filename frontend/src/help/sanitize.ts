import DOMPurify from 'dompurify';

/**
 * The second lock on help HTML: the browser cleans it again with the server's jsoup allow-list before it goes into
 * innerHTML. A gap on one side should not become a script in somebody's session.
 */
const TAGS = ['p', 'br', 'h2', 'h3', 'h4', 'b', 'strong', 'i', 'em', 'u', 's', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'div'];
const ATTRS = ['href', 'rel', 'target', 'src', 'alt', 'colspan', 'rowspan', 'data-callout', 'data-roles'];
const CALLOUTS = new Set(['info', 'warning', 'success']);
/** A section for some roles: the server already cut what this reader may not see, the value is a plain role list. */
const ROLE_LIST = /^[A-Z0-9_]{1,64}(,[A-Z0-9_]{1,64})*$/;

/** https, mailto, or a relative address - never javascript:, data: or a foreign scheme. */
export const safeHref = (href: string) =>
  /^(https:\/\/|mailto:)/i.test(href) || (/^(\/(?!\/)|#|\.{0,2}\/?[\w-])/.test(href) && !/^[a-z][a-z0-9+.-]*:/i.test(href));
/** Images only from the help asset store, or relative. */
export const safeImageSrc = (src: string) =>
  /^(\/[\w-]+)*\/api\/help\/assets\/[\w-]+$/.test(src) || (!/^[a-z][a-z0-9+.-]*:/i.test(src) && !src.startsWith('//'));

/* An own instance: the hooks below must not change what anybody else's DOMPurify keeps. */
let purifier: ReturnType<typeof DOMPurify> | null = null;
function instance() {
  if (purifier) return purifier;
  purifier = DOMPurify(window);
  purifier.addHook('uponSanitizeAttribute', (node, data) => {
    const name = data.attrName;
    const value = (data.attrValue || '').trim();
    if (name === 'href' && !safeHref(value)) data.keepAttr = false;
    if (name === 'src' && (node.nodeName !== 'IMG' || !safeImageSrc(value))) data.keepAttr = false;
    if (name === 'data-callout' && (node.nodeName !== 'DIV' || !CALLOUTS.has(value))) data.keepAttr = false;
    if (name === 'data-roles' && (node.nodeName !== 'DIV' || !ROLE_LIST.test(value))) data.keepAttr = false;
    if ((name === 'colspan' || name === 'rowspan') && !/^\d{1,2}$/.test(value)) data.keepAttr = false;
  });
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName === 'A' && node.getAttribute('href')) {
      // External links leave the application in a new tab and take nothing with them.
      if (/^https:\/\//i.test(node.getAttribute('href') || '')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('target');
      }
    }
    if (node.nodeName === 'IMG' && !node.getAttribute('src')) node.remove();
  });
  return purifier;
}

export function sanitizeHelpHtml(html: string | null | undefined): string {
  if (!html) return '';
  return instance().sanitize(html, {
    ALLOWED_TAGS: TAGS,
    ALLOWED_ATTR: ATTRS,
    ALLOW_DATA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
  }) as unknown as string;
}
