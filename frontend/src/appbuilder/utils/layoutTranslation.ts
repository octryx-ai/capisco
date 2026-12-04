/**
 * Shows a page in the viewer's language by replacing texts with translations of their place key
 * "page.<page>.<widget>.<setting>". The key rules MUST match LayoutTexts.java (both tests pin the same example).
 */
type Lookup = (key: string) => string | undefined;

const TEXT_KEYS = new Set(['content', 'label', 'title', 'text', 'emptyText', 'placeholder', 'helpText',
  'description', 'submitLabel', 'disclosureTitle', 'sourceNotice', 'xAxisLabel', 'yAxisLabel', 'applyLabel',
  'tooltip', 'defaultText', 'summaryTitle', 'scopeNotice', 'confirmationMessage', 'successText', 'closeLabel',
  'subtitle', 'heading', 'caption', 'buttonLabel', 'noDataText', 'singlePointNotice', 'detail', 'workflowLabel']);
const JSON_KEYS = new Set(['fields', 'columnConfigs', 'filters', 'signals', 'roles', 'sectionTabs',
  'schema', 'seriesLabels', 'options', 'mapping', 'buttons', 'subActions', 'mainAction', 'tabs', 'items',
  'primaryNavigation', 'steps']);
const CODE_CONTENT = new Set(['html', 'codeviewer', 'customwidget', 'iframe', 'jsonviewer', 'image', 'document', 'script']);
const VALUE_MAPS = new Set(['seriesLabels']);
const LETTER = /\p{L}/u;

export const safe = (part: string): string => String(part).trim().replace(/[^A-Za-z0-9_-]/g, '_');
const join = (a: string, b: string): string => (a ? `${a}.${b}` : b);

const segment = (item: any, index: number): string => {
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    for (const id of ['id', 'field', 'value', 'key', 'name']) {
      const v = item[id];
      if ((typeof v === 'string' || typeof v === 'number') && String(v).trim() !== '') return safe(String(v));
    }
  }
  return String(index);
};

const isText = (text: string): boolean => {
  const t = text.trim();
  return t !== '' && !t.startsWith('t:') && LETTER.test(t) && !t.includes('{{') && !t.includes('${') && t.length <= 2000;
};

const looksLikeJson = (text: string): boolean => {
  const t = text.trim();
  return t.startsWith('{') || t.startsWith('[');
};

/** A page name as a key part: lower case, umlauts spelled out, everything else "-" (as TextRegistry.slug). */
export const pageSlug = (name: string | undefined | null): string => {
  let s = (name && name.trim() ? name : 'page').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  s = s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');
  if (!s) return 'page';
  return s.length > 60 ? s.slice(0, 60) : s;
};

export const pageKey = (pageName: string | undefined | null, location: string): string => {
  const key = `page.${pageSlug(pageName)}.${location}`;
  return key.length <= 240 ? key : key.slice(0, 240);
};

/** Every text of a layout with its location - the same list the backend registers (for tests and tools). */
export const layoutTextLocations = (layout: any): Array<{ location: string; text: string }> => {
  const found: Array<{ location: string; text: string }> = [];
  walk(layout, '', undefined, false, (location, text) => { found.push({ location, text: text.trim() }); return undefined; });
  return found;
};

/**
 * A copy of the layout with every text replaced by its translation where one exists; the input is not changed.
 */
export const translateLayout = <T>(layout: T, pageName: string | undefined | null, lookup: Lookup): T => {
  const copy = JSON.parse(JSON.stringify(layout ?? {}));
  walk(copy, '', undefined, false, (location) => {
    const translated = lookup(pageKey(pageName, location));
    return translated && translated.trim() ? translated : undefined;
  });
  return copy;
};

/**
 * Walks like LayoutTexts.walk. `visit` gets the location and text of every text and may return a replacement, which
 * is written in place (inside JSON-valued settings the setting is serialised again).
 */
function walk(node: any, path: string, componentType: string | undefined, inComponentList: boolean,
              visit: (location: string, text: string) => string | undefined): void {
  if (node === null || node === undefined) return;
  if (Array.isArray(node)) {
    node.forEach((item, i) => walk(item, join(path, segment(item, i)), componentType, false, visit));
    return;
  }
  if (typeof node !== 'object') return;
  const component = typeof node.id === 'string' && (inComponentList || 'components' in node);
  const type = component && typeof node.type === 'string' ? node.type : componentType;
  const here = component ? safe(node.id) : path;
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (key === 'components' || key === 'containers') {
      if (Array.isArray(value)) value.forEach(child => walk(child, here, type, true, visit));
      continue;
    }
    const at = key === 'properties' ? here : join(here, safe(key));
    if (typeof value === 'string') {
      if (JSON_KEYS.has(key) && looksLikeJson(value)) {
        let inner: any;
        try { inner = JSON.parse(value); } catch { continue; }
        let changed = false;
        if (VALUE_MAPS.has(key) && inner && typeof inner === 'object' && !Array.isArray(inner)) {
          for (const k of Object.keys(inner)) {
            const v = typeof inner[k] === 'string' ? inner[k] : '';
            if (!isText(v)) continue;
            const replacement = visit(join(at, safe(k)), v);
            if (replacement !== undefined) { inner[k] = replacement; changed = true; }
          }
        } else {
          walk(inner, at, type, false, (location, text) => {
            const replacement = visit(location, text);
            if (replacement !== undefined) changed = true;
            return replacement;
          });
        }
        if (changed) node[key] = JSON.stringify(inner);
      } else if (TEXT_KEYS.has(key) && !(key === 'content' && type && CODE_CONTENT.has(type)) && isText(value)) {
        const replacement = visit(at, value);
        if (replacement !== undefined) node[key] = replacement;
      }
    } else if (value && typeof value === 'object') {
      walk(value, at, type, false, visit);
    }
  }
}

/** "list.<list>.<code>.<display|text>" - the key a mapping list text is registered under (TextRegistry.listKeyOf). */
export const listKey = (listName: string | undefined | null, code: string, part: 'display' | 'text'): string => {
  const key = `list.${pageSlug(listName)}.${safe(code)}.${part}`;
  return key.length <= 240 ? key : key.slice(0, 240);
};

/**
 * The items of a mapping list with their typed texts pointing at their translation key ("t:list...."), where one is
 * registered - the widgets resolve "t:" keys in the viewer's language anyway, so a language switch needs nothing more.
 * Items without a registered translation and texts that already are keys stay as they are.
 */
export const translatableListItems = <T extends { sourceValue?: string; displayValue?: string; textValue?: string }>(
  listName: string | undefined | null, items: T[], exists: (key: string) => boolean): T[] =>
  items.map(item => {
    const code = item?.sourceValue;
    if (!code) return item;
    const copy: any = { ...item };
    for (const [field, part] of [['displayValue', 'display'], ['textValue', 'text']] as const) {
      const value = copy[field];
      if (typeof value !== 'string' || !value.trim() || value.startsWith('t:')) continue;
      const key = listKey(listName, code, part);
      if (exists(key)) copy[field] = `t:${key}`;
    }
    return copy;
  });
