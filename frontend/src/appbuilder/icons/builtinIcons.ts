/**
 * The illustrated built-in pictures (complete 64x64 full-colour SVGs that read on light and dark surfaces), used when a
 * page sets iconSet 'illustrated'. The default set is lineIcons.ts with the same keys, and an administrator's upload
 * under the same key replaces either.
 */
import { LINE_ICONS, lineDiscSvg } from './lineIcons';

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">${body}</svg>`;

export interface BuiltinIcon {
  /** English label for the library page (the key is what pages store). */
  label: string;
  /** Library section: entities of a network, or business categories. */
  group: 'entity' | 'category' | 'state';
  svg: string;
}

export const BUILTIN_ICONS: Record<string, BuiltinIcon> = {
  card: {
    label: 'Card',
    group: 'entity',
    svg: svg(
      '<rect x="4" y="13" width="56" height="38" rx="6" fill="#565d78"/>' +
        '<rect x="11" y="20" width="11" height="9" rx="2" fill="#f6c343"/><path d="M11 24.5h11M16.5 20v9" stroke="#c99a1c" stroke-width="1"/>' +
        '<circle cx="44" cy="25" r="5" fill="#eb4d4b"/><circle cx="51" cy="25" r="5" fill="#f6c343" fill-opacity=".9"/>' +
        '<rect x="11" y="35" width="8" height="3" rx="1.5" fill="#c6cbe0"/><rect x="22" y="35" width="8" height="3" rx="1.5" fill="#c6cbe0"/>' +
        '<rect x="33" y="35" width="8" height="3" rx="1.5" fill="#c6cbe0"/><rect x="44" y="35" width="8" height="3" rx="1.5" fill="#c6cbe0"/>' +
        '<rect x="11" y="42" width="18" height="2.5" rx="1.25" fill="#8e94ad"/>'
    )
  },
  shop: {
    label: 'Shop',
    group: 'entity',
    svg: svg(
      '<rect x="9" y="28" width="46" height="28" rx="3" fill="#e9edf5"/>' +
        '<path d="M6 16l5-9h42l5 9z" fill="#3f8ed8"/>' +
        '<path d="M6 16h52v6a6.5 6.5 0 0 1-13 0 6.5 6.5 0 0 1-13 0 6.5 6.5 0 0 1-13 0 6.5 6.5 0 0 1-13 0z" fill="#eb5757"/>' +
        '<path d="M19 16v6a6.5 6.5 0 0 1-13 0v-6zM45 16v6a6.5 6.5 0 0 1-13 0v-6z" fill="#fff" fill-opacity=".85"/>' +
        '<rect x="15" y="35" width="14" height="21" rx="1.5" fill="#3f8ed8"/><rect x="34" y="35" width="15" height="11" rx="1.5" fill="#9ec9f0"/>' +
        '<circle cx="26" cy="46" r="1.3" fill="#fff"/>'
    )
  },
  target: {
    label: 'Target',
    group: 'entity',
    svg: svg(
      '<circle cx="30" cy="34" r="25" fill="#e8505b"/><circle cx="30" cy="34" r="18" fill="#fff"/>' +
        '<circle cx="30" cy="34" r="11.5" fill="#e8505b"/><circle cx="30" cy="34" r="5" fill="#fff"/>' +
        '<path d="M30 34L52 12" stroke="#5b4a3a" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M50 6l2 8 8 2-6 6-8-2-2-8z" fill="#f6c343"/><path d="M52 14l-6-6M54 18l6-6" stroke="#e0a91f" stroke-width="1.5"/>'
    )
  },
  device: {
    label: 'Device (phone)',
    group: 'entity',
    svg: svg(
      '<rect x="16" y="3" width="32" height="58" rx="7" fill="#33384d"/><rect x="19.5" y="9" width="25" height="44" rx="2.5" fill="#6db3f2"/>' +
        '<path d="M19.5 40l9-8 6 5 10-9v25h-25z" fill="#4a90d9"/><circle cx="27" cy="20" r="4" fill="#f6c343"/>' +
        '<rect x="28" y="5.5" width="8" height="1.8" rx=".9" fill="#5a6077"/><circle cx="32" cy="57" r="1.8" fill="#5a6077"/>'
    )
  },
  computer: {
    label: 'Computer',
    group: 'entity',
    svg: svg(
      '<rect x="9" y="10" width="46" height="32" rx="3" fill="#33384d"/><rect x="12.5" y="13.5" width="39" height="25" rx="1.5" fill="#6db3f2"/>' +
        '<path d="M4 46h56l-4 7H8z" fill="#9aa1b8"/><rect x="26" y="46" width="12" height="2.5" rx="1.25" fill="#6d7390"/>' +
        '<path d="M18 31l7-6 5 4 8-7 8 7" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    )
  },
  phone: {
    label: 'Phone number',
    group: 'entity',
    svg: svg(
      '<circle cx="32" cy="32" r="28" fill="#27ae60"/>' +
        '<path d="M24.5 17.5c1.5-1 3.4-.6 4.3 1l3 5.2c.8 1.4.4 3.1-.9 4.1l-2.4 1.8c1.5 3.6 4.3 6.5 7.9 8l1.8-2.4c1-1.3 ' +
        '2.8-1.7 4.1-.9l5.2 3c1.6.9 2 2.8 1 4.3l-1.8 2.6c-1.4 2-4 2.9-6.3 2.1C30.7 44.1 21 34.5 17.8 24.8c-.8-2.3 ' +
        '0-4.9 2.1-6.3z" fill="#fff"/>'
    )
  },
  email: {
    label: 'E-mail address',
    group: 'entity',
    svg: svg(
      '<rect x="5" y="13" width="54" height="38" rx="5" fill="#f2c94c"/>' +
        '<path d="M5 18l27 19 27-19" stroke="#c9952a" stroke-width="3" fill="none" stroke-linejoin="round"/>' +
        '<path d="M5 47l19-14M59 47L40 33" stroke="#e0b23c" stroke-width="2"/>'
    )
  },
  ip: {
    label: 'IP address / network',
    group: 'entity',
    svg: svg(
      '<circle cx="32" cy="32" r="27" fill="#2d9cdb"/>' +
        '<path d="M5 32h54M32 5c-9 8-9 46 0 54M32 5c9 8 9 46 0 54M10 18h44M10 46h44" stroke="#bfe3fa" stroke-width="2.5" fill="none"/>' +
        '<circle cx="32" cy="32" r="27" fill="none" stroke="#1a6fa3" stroke-width="2"/>'
    )
  },
  person: {
    label: 'Person',
    group: 'entity',
    svg: svg(
      '<circle cx="32" cy="32" r="28" fill="#dfe7f5"/><circle cx="32" cy="25" r="11" fill="#f2b48c"/>' +
        '<path d="M21 23c0-8 5-12 11-12s11 4 11 12c-3-4-8-5-11-5s-8 1-11 5z" fill="#5b4636"/>' +
        '<path d="M11.5 51c3.5-8 11-12 20.5-12s17 4 20.5 12A27.9 27.9 0 0 1 32 60a27.9 27.9 0 0 1-20.5-9z" fill="#3f8ed8"/>'
    )
  },
  account: {
    label: 'Account',
    group: 'entity',
    svg: svg(
      '<rect x="6" y="10" width="52" height="44" rx="6" fill="#6c5ce7"/><rect x="6" y="20" width="52" height="7" fill="#4b3cc4"/>' +
        '<rect x="13" y="34" width="22" height="4" rx="2" fill="#d6d1ff"/><rect x="13" y="42" width="14" height="4" rx="2" fill="#a99ff5"/>' +
        '<circle cx="47" cy="41" r="6" fill="#ffd166"/>' +
        '<path d="M47 37.5v7M45 39.2h3.2a1.4 1.4 0 0 1 0 2.8h-2.4a1.4 1.4 0 0 0 0 2.8H49" stroke="#b7852a" stroke-width="1.3" fill="none"/>'
    )
  },
  bank: {
    label: 'Bank',
    group: 'entity',
    svg: svg(
      '<path d="M32 4L5 18v5h54v-5z" fill="#3f8ed8"/><circle cx="32" cy="15" r="3" fill="#f6c343"/>' +
        '<g fill="#cfd8e8"><rect x="10" y="26" width="6" height="22"/><rect x="21" y="26" width="6" height="22"/>' +
        '<rect x="37" y="26" width="6" height="22"/><rect x="48" y="26" width="6" height="22"/></g>' +
        '<rect x="6" y="49" width="52" height="5" fill="#8a98b5"/><rect x="3" y="55" width="58" height="5" rx="1.5" fill="#56627d"/>'
    )
  },
  wallet: {
    label: 'Wallet',
    group: 'entity',
    svg: svg(
      '<rect x="5" y="14" width="50" height="40" rx="6" fill="#8b5a3c"/><path d="M11 14l30-9 4 9z" fill="#c98b5f"/>' +
        '<rect x="36" y="27" width="23" height="14" rx="4" fill="#a8704b"/><circle cx="44" cy="34" r="3" fill="#f6c343"/>'
    )
  },
  location: {
    label: 'Location',
    group: 'entity',
    svg: svg('<path d="M32 60S12 38 12 24a20 20 0 0 1 40 0c0 14-20 36-20 36z" fill="#eb5757"/><circle cx="32" cy="24" r="8" fill="#fff"/>')
  },
  alert: {
    label: 'Alert',
    group: 'state',
    svg: svg(
      '<path d="M28.5 7.5a4 4 0 0 1 7 0l24 42a4 4 0 0 1-3.5 6H8a4 4 0 0 1-3.5-6z" fill="#f2994a"/>' +
        '<rect x="29.5" y="21" width="5" height="19" rx="2.5" fill="#fff"/><circle cx="32" cy="46.5" r="3" fill="#fff"/>'
    )
  },
  flagged: {
    label: 'Flagged',
    group: 'state',
    svg: svg(
      '<path d="M32 4l23 9v17c0 15-10 25-23 30C19 55 9 45 9 30V13z" fill="#d63031"/>' +
        '<path d="M23 23l18 18M41 23L23 41" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'
    )
  },
  verified: {
    label: 'Verified',
    group: 'state',
    svg: svg(
      '<path d="M32 4l23 9v17c0 15-10 25-23 30C19 55 9 45 9 30V13z" fill="#27ae60"/>' +
        '<path d="M21 32l8 8 15-16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    )
  },
  unknown: {
    label: 'Unknown',
    group: 'state',
    svg: svg(
      '<circle cx="32" cy="32" r="27" fill="#9aa1b8"/>' +
        '<path d="M24 25a8 8 0 1 1 11.5 7.2c-2.2 1-3.5 2.6-3.5 5v1.8" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="32" cy="47" r="3.2" fill="#fff"/>'
    )
  },

  // Categories
  grocery: {
    label: 'Groceries',
    group: 'category',
    svg: svg(
      '<path d="M6 22h52l-6 30a4 4 0 0 1-4 3H16a4 4 0 0 1-4-3z" fill="#27ae60"/>' +
        '<path d="M20 22l8-14M44 22l-8-14" stroke="#7a5a3a" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M20 30v18M32 30v18M44 30v18" stroke="#1e8449" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="26" cy="17" r="6" fill="#eb5757"/><circle cx="39" cy="16" r="5" fill="#f6c343"/>'
    )
  },
  restaurant: {
    label: 'Restaurants',
    group: 'category',
    svg: svg(
      '<circle cx="32" cy="32" r="28" fill="#f2994a"/><circle cx="32" cy="32" r="17" fill="#fff"/>' +
        '<path d="M20 13v14a3 3 0 0 0 6 0V13M23 27v24" stroke="#7a4a1f" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<path d="M44 51V13c-4 3-6 9-6 15h6" stroke="#7a4a1f" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    )
  },
  travel: {
    label: 'Travel / airlines',
    group: 'category',
    svg: svg(
      '<circle cx="32" cy="32" r="28" fill="#56ccf2"/>' +
        '<path d="M30 10c1.5-2.5 4.5-2.5 6 0l1 14 16 9v5l-16-4-1 11 5 4v4l-9-2-9 2v-4l5-4-1-11-16 4v-5l16-9z" fill="#fff"/>'
    )
  },
  hotel: {
    label: 'Hotels',
    group: 'category',
    svg: svg(
      '<rect x="4" y="30" width="56" height="16" rx="3" fill="#9b51e0"/><rect x="4" y="14" width="6" height="40" rx="2" fill="#6d34a8"/>' +
        '<rect x="54" y="38" width="6" height="16" rx="2" fill="#6d34a8"/><circle cx="19" cy="24" r="6" fill="#f2c9a0"/>' +
        '<rect x="27" y="20" width="29" height="10" rx="4" fill="#d9c2f5"/>'
    )
  },
  fuel: {
    label: 'Fuel',
    group: 'category',
    svg: svg(
      '<rect x="10" y="8" width="30" height="50" rx="4" fill="#eb5757"/><rect x="15" y="14" width="20" height="13" rx="2" fill="#fde2e2"/>' +
        '<path d="M40 22h6a4 4 0 0 1 4 4v20a3 3 0 0 0 6 0V24l-6-8" stroke="#56627d" stroke-width="3.5" fill="none" ' +
        'stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="6" y="54" width="38" height="6" rx="2" fill="#56627d"/>'
    )
  },
  games: {
    label: 'Games',
    group: 'category',
    svg: svg(
      '<rect x="6" y="18" width="30" height="30" rx="5" fill="#fff" stroke="#d63031" stroke-width="3" transform="rotate(-12 21 33)"/>' +
        '<g fill="#d63031"><circle cx="14" cy="27" r="2.6"/><circle cx="21" cy="33" r="2.6"/><circle cx="28" cy="39" r="2.6"/></g>' +
        '<rect x="30" y="14" width="28" height="28" rx="5" fill="#d63031" transform="rotate(14 44 28)"/>' +
        '<g fill="#fff"><circle cx="38" cy="21" r="2.4"/><circle cx="50" cy="24" r="2.4"/>' +
        '<circle cx="37" cy="33" r="2.4"/><circle cx="48" cy="36" r="2.4"/></g>'
    )
  },
  electronics: {
    label: 'Electronics',
    group: 'category',
    svg: svg(
      '<rect x="5" y="9" width="54" height="36" rx="4" fill="#33384d"/><rect x="9" y="13" width="46" height="28" rx="2" fill="#56ccf2"/>' +
        '<path d="M24 55h16M32 45v10" stroke="#56627d" stroke-width="4" stroke-linecap="round"/><path d="M34 18l-8 12h7l-3 9 9-13h-7z" fill="#f6c343"/>'
    )
  },
  digital: {
    label: 'Digital goods',
    group: 'category',
    svg: svg(
      '<path d="M18 46a12 12 0 0 1-1-24 16 16 0 0 1 30.5 3A10.5 10.5 0 0 1 47 46z" fill="#6c8cf5"/>' +
        '<path d="M32 26v20M24.5 39l7.5 7.5 7.5-7.5" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    )
  },
  transfer: {
    label: 'Money transfer',
    group: 'category',
    svg: svg(
      '<circle cx="32" cy="32" r="28" fill="#00b894"/>' +
        '<path d="M16 25h30l-7-7M48 39H18l7 7" stroke="#fff" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    )
  },
  fashion: {
    label: 'Fashion',
    group: 'category',
    svg: svg('<path d="M22 6l10 6 10-6 16 10-6 12-6-3v33H18V25l-6 3-6-12z" fill="#e84393"/><path d="M26 8a6 6 0 0 0 12 0" fill="#c2186a"/>')
  },
  health: {
    label: 'Health',
    group: 'category',
    svg: svg('<rect x="5" y="5" width="54" height="54" rx="12" fill="#eb5757"/><path d="M26 15h12v11h11v12H38v11H26V38H15V26h11z" fill="#fff"/>')
  },
  telecom: {
    label: 'Telecom',
    group: 'category',
    svg: svg(
      '<path d="M32 26l-10 32M32 26l10 32M25 47h14" stroke="#56627d" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="32" cy="23" r="5" fill="#3f8ed8"/>' +
        '<path d="M21 13a15 15 0 0 0 0 20M43 13a15 15 0 0 1 0 20M14 7a24 24 0 0 0 0 32M50 7a24 24 0 0 1 0 32" ' +
        'stroke="#3f8ed8" stroke-width="3" fill="none" stroke-linecap="round"/>'
    )
  },
  cash: {
    label: 'Cash',
    group: 'category',
    svg: svg(
      '<rect x="4" y="16" width="56" height="32" rx="4" fill="#6fcf97"/>' +
        '<rect x="9" y="21" width="46" height="22" rx="2" fill="none" stroke="#2f9e60" stroke-width="2"/>' +
        '<circle cx="32" cy="32" r="8" fill="#2f9e60"/><path d="M32 27v10" stroke="#e9fbef" stroke-width="2.5" stroke-linecap="round"/>'
    )
  },
  transport: {
    label: 'Transport',
    group: 'category',
    svg: svg(
      '<rect x="8" y="6" width="48" height="44" rx="8" fill="#f2c94c"/><rect x="13" y="12" width="38" height="18" rx="3" fill="#bfe3fa"/>' +
        '<circle cx="19" cy="40" r="4" fill="#56627d"/><circle cx="45" cy="40" r="4" fill="#56627d"/>' +
        '<rect x="12" y="50" width="8" height="8" rx="2" fill="#56627d"/><rect x="44" y="50" width="8" height="8" rx="2" fill="#56627d"/>'
    )
  },
  entertainment: {
    label: 'Entertainment',
    group: 'category',
    svg: svg(
      '<path d="M6 18a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12z" fill="#9b51e0"/>' +
        '<path d="M40 14v36" stroke="#d9c2f5" stroke-width="2" stroke-dasharray="3 3"/>' +
        '<path d="M23 24l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="#f6c343"/>'
    )
  },
  ecommerce: {
    label: 'Online shop',
    group: 'category',
    svg: svg(
      '<path d="M4 9h9l7 32h32l6-22H17" stroke="#3f8ed8" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M19 19h37l-5 18H23z" fill="#9ec9f0"/><circle cx="24" cy="51" r="5" fill="#3f8ed8"/><circle cx="48" cy="51" r="5" fill="#3f8ed8"/>'
    )
  }
};

/** Which built-in family draws a key: the line icons (default) or the illustrated pictures. */
export type IconSet = 'line' | 'illustrated';
export const iconSetName = (raw: unknown): IconSet =>
  String(raw ?? '')
    .trim()
    .toLowerCase() === 'illustrated'
    ? 'illustrated'
    : 'line';

/** Keys in the order the library page shows them (the line set holds every illustrated key and a few more). */
export const BUILTIN_ICON_KEYS = Array.from(new Set([...Object.keys(LINE_ICONS), ...Object.keys(BUILTIN_ICONS)]));

/**
 * Common words for the same thing. A node type 'shop', 'store' or 'vendor' finds
 * its picture without a mapping; explicit mappings always win.
 */
export const BUILTIN_ALIASES: Record<string, string> = {
  store: 'shop',
  retailer: 'shop',
  vendor: 'shop',
  mobile: 'device',
  smartphone: 'device',
  browser: 'computer',
  pc: 'computer',
  laptop: 'computer',
  msisdn: 'phone',
  'phone-number': 'phone',
  mail: 'email',
  'e-mail': 'email',
  network: 'ip',
  'ip-address': 'ip',
  ip_address: 'ip',
  customer: 'person',
  user: 'person',
  client: 'person',
  iban: 'account',
  bank_account: 'account',
  institution: 'bank',
  place: 'location',
  city: 'location',
  country: 'location',
  warning: 'alert',
  alerted: 'alert',
  plant: 'factory',
  site: 'factory',
  gear: 'cog',
  equipment: 'cog',
  'production-line': 'line',
  production_line: 'line',
  conveyor: 'line',
  depot: 'warehouse',
  maintenance: 'wrench',
  sensor: 'gauge',
  power: 'energy',
  electricity: 'energy',
  thermometer: 'temperature',
  lighting: 'lamp',
  light: 'lamp',
  flame: 'candle',
  seasonal: 'gift',
  present: 'gift',
  sofa: 'furniture',
  book: 'books',
  candy: 'sweets'
};

const encodeSvg = (text: string): string => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);

/** A key or one of its aliases as the key the built-in sets know; null when neither set knows it. */
export const builtinKey = (key: string): string | null => {
  const k = String(key || '')
    .trim()
    .toLowerCase();
  if (LINE_ICONS[k] || BUILTIN_ICONS[k]) return k;
  const alias = BUILTIN_ALIASES[k];
  return alias && (LINE_ICONS[alias] || BUILTIN_ICONS[alias]) ? alias : null;
};

/** The colour of the line pictures when the caller names none (a neutral ink). */
export const LINE_DEFAULT_COLOR = '#4a5058';

/**
 * The picture of a built-in key as an image URL, or null when the key is not built in. The line set draws the glyph on
 * a soft disc in `color`; the illustrated set falls back to the line picture for keys only the line set has.
 */
export const builtinIconUrl = (key: string, set: IconSet = 'line', color = LINE_DEFAULT_COLOR): string | null => {
  const k = builtinKey(key);
  if (!k) return null;
  if (set === 'illustrated' && BUILTIN_ICONS[k]) return encodeSvg(BUILTIN_ICONS[k].svg);
  const line = lineDiscSvg(k, color);
  return line ? encodeSvg(line) : BUILTIN_ICONS[k] ? encodeSvg(BUILTIN_ICONS[k].svg) : null;
};

/** Label and library section of a built-in key (either set). */
export const builtinIconInfo = (key: string): { label: string; group: 'entity' | 'category' | 'state' } | null => {
  const k = builtinKey(key);
  const icon = k ? LINE_ICONS[k] || BUILTIN_ICONS[k] : null;
  return icon ? { label: icon.label, group: icon.group } : null;
};

export const svgDataUrl = encodeSvg;

/**
 * Gives an SVG an intrinsic size taken from its viewBox when the root element has none. Browsers treat a sizeless SVG
 * image as 300x150, which squeezes it when drawn into a square node.
 */
export const withIntrinsicSize = (text: string, size = 128): string => {
  const open = /<svg\b[^>]*>/i.exec(text);
  if (!open || /\swidth\s*=/.test(open[0])) return text;
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(open[0]);
  const ratio = vb && Number(vb[1]) > 0 ? Number(vb[2]) / Number(vb[1]) : 1;
  const sized = open[0].replace(/^<svg\b/i, `<svg width="${size}" height="${Math.round(size * ratio)}"`);
  return text.slice(0, open.index) + sized + text.slice(open.index + open[0].length);
};
