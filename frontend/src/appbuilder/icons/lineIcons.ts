import { OBJECT_LINE_ICONS } from './objectLineIcons';
import { EQUIPMENT_LINE_ICONS } from './equipmentLineIcons';
import { GOODS_LINE_ICONS } from './goodsLineIcons';

/**
 * The default built-in icons: one family of Lucide line glyphs (ISC licence) on a 24 grid, copied as SVG text because
 * canvas renderers need it synchronously. Glyphs carry no colour of their own; the caller strokes them, so one glyph
 * serves light and dark mode.
 */

export interface LineIcon {
  /** English label for the library page (the key is what pages store). */
  label: string;
  group: 'entity' | 'category' | 'state';
  /** SVG elements on a 24x24 grid, stroke and fill left to the caller. */
  glyph: string;
}

/** One stroke width for every glyph (24 grid units), whatever the size it is drawn at. */
export const LINE_STROKE = 1.75;

export const LINE_ICONS: Record<string, LineIcon> = {
  ...OBJECT_LINE_ICONS,
  ...EQUIPMENT_LINE_ICONS,
  ...GOODS_LINE_ICONS,
  card: { label: 'Card', group: 'entity', glyph: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>' }, // credit-card
  shop: {
    label: 'Shop',
    group: 'entity',
    glyph:
      '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>' +
      '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>' +
      '<path d="M2 7h20"/>' +
      '<path d="M22 7v3a2 2 0 0 1-2 2v0a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 ' +
      '1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 ' +
      '2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12v0a2 2 0 0 1-2-2V7"/>'
  }, // store
  target: {
    label: 'Target',
    group: 'entity',
    glyph:
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>' +
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'
  }, // target
  device: { label: 'Device (phone)', group: 'entity', glyph: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>' }, // smartphone
  computer: {
    label: 'Computer',
    group: 'entity',
    glyph: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>'
  }, // monitor
  phone: {
    label: 'Phone number',
    group: 'entity',
    glyph:
      '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 ' +
      '1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 ' +
      '0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'
  }, // phone
  email: {
    label: 'E-mail address',
    group: 'entity',
    glyph: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'
  }, // mail
  ip: {
    label: 'IP address / network',
    group: 'entity',
    glyph:
      '<circle cx="12" cy="12" r="10"/><line x1="2" x2="22" y1="12" y2="12"/>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'
  }, // globe
  person: { label: 'Person', group: 'entity', glyph: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' }, // user
  account: {
    label: 'Account',
    group: 'entity',
    glyph:
      '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 ' +
      '4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/>' +
      '<path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>'
  }, // badge-dollar-sign
  bank: {
    label: 'Bank',
    group: 'entity',
    glyph:
      '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/>' +
      '<line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/>' +
      '<line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>'
  }, // landmark
  wallet: {
    label: 'Wallet',
    group: 'entity',
    glyph: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>'
  }, // wallet
  location: {
    label: 'Location',
    group: 'entity',
    glyph:
      '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>' +
      '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'
  }, // map-pin
  address: {
    label: 'Address',
    group: 'entity',
    glyph:
      '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' +
      '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>'
  }, // home
  alert: {
    label: 'Alert',
    group: 'state',
    glyph: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'
  }, // alert-triangle
  flagged: {
    label: 'Flagged',
    group: 'state',
    glyph:
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/>' +
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/>'
  }, // shield-alert
  verified: { label: 'Verified', group: 'state', glyph: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>' }, // shield-check
  unknown: {
    label: 'Unknown',
    group: 'state',
    glyph: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'
  }, // help-circle
  grocery: {
    label: 'Groceries',
    group: 'category',
    glyph: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" x2="21" y1="6" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>'
  }, // shopping-bag
  restaurant: {
    label: 'Restaurants',
    group: 'category',
    glyph: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>'
  }, // utensils
  travel: {
    label: 'Travel / airlines',
    group: 'category',
    glyph:
      '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 ' +
      '6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 ' +
      '1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>'
  }, // plane
  hotel: {
    label: 'Hotels',
    group: 'category',
    glyph: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>'
  }, // bed-double
  fuel: {
    label: 'Fuel',
    group: 'category',
    glyph:
      '<line x1="3" x2="15" y1="22" y2="22"/><line x1="4" x2="14" y1="9" y2="9"/>' +
      '<path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/>' +
      '<path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>'
  }, // fuel
  games: {
    label: 'Games',
    group: 'category',
    glyph:
      '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/>' +
      '<path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/>' +
      '<path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>'
  }, // dices
  electronics: {
    label: 'Electronics',
    group: 'category',
    glyph:
      '<path d="M18 8V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h8"/><path d="M10 19v-3.96 3.15"/>' +
      '<path d="M7 19h5"/><rect width="6" height="10" x="16" y="12" rx="2"/>'
  }, // monitor-smartphone
  digital: {
    label: 'Digital goods',
    group: 'category',
    glyph: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m8 17 4 4 4-4"/>'
  }, // download-cloud
  transfer: {
    label: 'Money transfer',
    group: 'category',
    glyph:
      '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>' +
      '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>'
  }, // arrow-left-right
  fashion: {
    label: 'Fashion',
    group: 'category',
    glyph:
      '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 ' +
      '2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>'
  }, // shirt
  health: {
    label: 'Health',
    group: 'category',
    glyph:
      '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>' +
      '<path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>'
  }, // heart-pulse
  telecom: {
    label: 'Telecom',
    group: 'category',
    glyph:
      '<path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9"/><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5"/>' +
      '<circle cx="12" cy="9" r="2"/><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47"/>' +
      '<path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1"/><path d="M9.5 18h5"/><path d="m8 22 4-11 4 11"/>'
  }, // radio-tower
  cash: {
    label: 'Cash',
    group: 'category',
    glyph: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>'
  }, // banknote
  transport: {
    label: 'Transport',
    group: 'category',
    glyph:
      '<path d="M19 17h2l.64-2.54c.24-.959.24-1.962 0-2.92l-1.07-4.27A3 3 0 0 0 17.66 5H4a2 2 0 0 0-2 2v10h2"/>' +
      '<path d="M14 17H9"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="17.5" r="2.5"/>'
  }, // bus
  entertainment: {
    label: 'Entertainment',
    group: 'category',
    glyph:
      '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>' +
      '<path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>'
  }, // ticket
  ecommerce: {
    label: 'Online shop',
    group: 'category',
    glyph:
      '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>' +
      '<path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>'
  }, // shopping-cart
  jewelry: { label: 'Jewellery', group: 'category', glyph: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>' } // gem
};

const SAFE_STROKE = /^#[0-9a-f]{3,8}$/i;

/**
 * A glyph as a complete SVG (no background), stroked in `color`. 128 px
 * intrinsic size so a canvas draws it sharp at the usual zoom levels.
 */
export const lineGlyphSvg = (key: string, color: string, strokeWidth = LINE_STROKE): string | null => {
  const icon =
    LINE_ICONS[
      String(key || '')
        .trim()
        .toLowerCase()
    ];
  if (!icon) return null;
  const stroke = SAFE_STROKE.test(color) ? color : '#4a5058';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="${stroke}" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${icon.glyph}</svg>`
  );
};

/**
 * The glyph on a soft disc in its colour - a self-contained picture for places
 * that draw the icon AS the node (the classic graph style, the library page).
 * The disc is a translucent tint, so it sits on light and dark surfaces.
 */
export const lineDiscSvg = (key: string, color: string): string | null => {
  const icon =
    LINE_ICONS[
      String(key || '')
        .trim()
        .toLowerCase()
    ];
  if (!icon) return null;
  const c = SAFE_STROKE.test(color) ? color : '#4a5058';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">` +
    `<circle cx="32" cy="32" r="30.5" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-width="1.5"/>` +
    `<svg x="18" y="18" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${LINE_STROKE}" ` +
    `stroke-linecap="round" stroke-linejoin="round">${icon.glyph}</svg></svg>`
  );
};
