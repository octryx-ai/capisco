/**
 * "Search settings" filters the rendered DOM, so it covers legacy panels too: a unit (data-prop-field element or child of
 * data-props-legacy) matches by its label text, and a matching section title shows its whole section.
 * Hidden elements get `hidden` plus data-search-miss, and only those are restored.
 */

const MISS = 'data-search-miss';
const LABEL_SELECTOR = 'label, legend, summary, h1, h2, h3, h4, h5, h6, [data-prop-label]';

export const normalise = (text: string) => text.toLocaleLowerCase().replace(/\s+/g, ' ').trim();

function hide(element: Element) {
  if (element.hasAttribute('hidden') && !element.hasAttribute(MISS)) return;
  element.setAttribute(MISS, '');
  element.setAttribute('hidden', '');
}

export function clearSearchFilter(root: Element) {
  root.querySelectorAll(`[${MISS}]`).forEach(element => {
    element.removeAttribute(MISS);
    element.removeAttribute('hidden');
  });
}

/** The words a unit is found by. */
function unitText(unit: Element): string {
  const parts: string[] = [];
  const labels = unit.matches(LABEL_SELECTOR) ? [unit] : Array.from(unit.querySelectorAll(LABEL_SELECTOR));
  labels.forEach(label => parts.push(label.textContent || ''));
  unit.querySelectorAll('[aria-label]').forEach(element => parts.push(element.getAttribute('aria-label') || ''));
  if (unit.hasAttribute('aria-label')) parts.push(unit.getAttribute('aria-label') || '');
  return normalise(parts.length ? parts.join(' ') : unit.textContent || '');
}

/** Direct field blocks of a legacy panel, looking through single wrapper elements. */
function legacyUnits(wrapper: Element): Element[] {
  let level: Element = wrapper;
  while (level.children.length === 1 && !level.children[0].matches('[data-prop-field], [data-prop-section], label, fieldset')) {
    level = level.children[0];
  }
  return Array.from(level.children);
}

function collectUnits(root: Element): Element[] {
  const units = new Set<Element>();
  root.querySelectorAll('[data-prop-field]').forEach(element => {
    // A field nested in another field (e.g. a segmented control inside a group) counts once.
    if (!element.parentElement?.closest('[data-prop-field]')) units.add(element);
  });
  root.querySelectorAll('[data-props-legacy]').forEach(wrapper => {
    legacyUnits(wrapper).forEach(unit => {
      // Sections inside legacy content are filtered as sections, their fields as units.
      if (unit.matches('[data-prop-section]') || unit.querySelector('[data-prop-section]')) return;
      if (!unit.closest('[data-prop-field]') || unit.matches('[data-prop-field]')) units.add(unit);
    });
  });
  // A unit inside another unit: keep the outer one only.
  return Array.from(units).filter(unit => !Array.from(units).some(other => other !== unit && other.contains(unit)));
}

/**
 * Applies the query below root. Returns the number of matching units
 * (0 with a non-empty query means "nothing found").
 */
export function applySearchFilter(root: Element, query: string): number {
  clearSearchFilter(root);
  const needle = normalise(query);
  if (!needle) return -1;

  const units = collectUnits(root);
  let matches = 0;
  const matched = new Set<Element>();
  units.forEach(unit => {
    if (unitText(unit).includes(needle)) { matched.add(unit); matches += 1; }
  });

  // Sections and groups, innermost first: a matching title reveals everything inside.
  const sections = Array.from(root.querySelectorAll('[data-prop-section], [data-prop-group]')).reverse();
  const revealed = new Set<Element>();
  sections.forEach(section => {
    const title = section.querySelector(':scope > .apb-prop-section__header [data-prop-label], :scope > [data-prop-group-title]');
    if (title && normalise(title.textContent || '').includes(needle)) {
      revealed.add(section);
      matches += 1;
    }
  });

  const insideRevealed = (element: Element) => Array.from(revealed).some(section => section.contains(element));
  units.forEach(unit => {
    if (!matched.has(unit) && !insideRevealed(unit)) hide(unit);
  });
  root.querySelectorAll('[data-prop-row]').forEach(row => {
    const fields = Array.from(row.children);
    if (fields.length && fields.every(field => field.hasAttribute(MISS))) hide(row);
  });
  sections.forEach(section => {
    if (revealed.has(section) || insideRevealed(section)) return;
    const visibleUnit = units.some(unit => section.contains(unit) && !unit.hasAttribute(MISS));
    const holdsMatch = Array.from(revealed).some(inner => section.contains(inner));
    if (!visibleUnit && !holdsMatch) hide(section);
  });
  return matches;
}
