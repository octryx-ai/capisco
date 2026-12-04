import type L from 'leaflet';
import type { CountryShape } from '../../countrycontext/countryModel';
import type { VizTheme } from '../../../viz/theme';

/**
 * Small Leaflet helpers the layers share: the bundled country outlines (lazy,
 * same file the choropleth uses - no request outside the app), keyboard access
 * for drawn paths, and the PNG export picture built from the map's own SVG
 * panes (tiles are pictures from another host and are left out).
 */
let shapesCache: Promise<CountryShape[]> | null = null;
export const loadCountryShapes = (): Promise<CountryShape[]> => {
  if (!shapesCache) {
    shapesCache = import('../../../assets/countries.json').then(m => (m.default || m) as unknown as CountryShape[]);
    shapesCache.catch(() => { shapesCache = null; });
  }
  return shapesCache;
};

/** Class of every clickable layer path (focus ring in GeoLayerMap's style). */
export const FOCUSABLE = 'apb-geo-focusable';

/**
 * Makes a drawn path reachable by keyboard: role button, a label, Enter / Space
 * call `activate()` (read from the ref on every key press, so it is never stale).
 */
export const keyboardPath = (layer: L.Layer, label: string, activate: (() => void) | null): void => {
  const el = (layer as unknown as { getElement?: () => Element | undefined }).getElement?.();
  if (!el) return;
  el.setAttribute('aria-label', label);
  if (!activate) return;
  // Leaflet takes className only when it builds the path; react-leaflet sets pathOptions later, so the class goes on here
  el.classList.add(FOCUSABLE);
  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'button');
  (el as HTMLElement).onkeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
  };
};

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * A detached SVG of what the map shows: the sea, then every Leaflet SVG pane in
 * stacking order at its place on screen. Leaflet writes the path styles as
 * attributes, so the clone looks like the map without the page's CSS.
 */
export const mapExportSvg = (container: HTMLElement | null, theme: VizTheme): SVGSVGElement | null => {
  if (!container) return null;
  const box = container.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const out = document.createElementNS(SVG_NS, 'svg');
  out.setAttribute('xmlns', SVG_NS);
  out.setAttribute('width', String(Math.round(box.width)));
  out.setAttribute('height', String(Math.round(box.height)));
  out.setAttribute('viewBox', `0 0 ${Math.round(box.width)} ${Math.round(box.height)}`);
  const sea = document.createElementNS(SVG_NS, 'rect');
  sea.setAttribute('width', '100%');
  sea.setAttribute('height', '100%');
  sea.setAttribute('fill', theme.plane);
  out.appendChild(sea);
  const zOf = (el: Element): number => {
    let z = 0;
    for (let p: Element | null = el.closest('.leaflet-pane'); p && p !== container; p = p.parentElement?.closest('.leaflet-pane') || null) {
      const v = parseInt((p as HTMLElement).style.zIndex || getComputedStyle(p).zIndex || '0', 10);
      if (Number.isFinite(v)) { z = v; break; }
    }
    return z;
  };
  const svgs = Array.from(container.querySelectorAll('.leaflet-pane svg')) as SVGSVGElement[];
  svgs.map((svg, order) => ({ svg, order, z: zOf(svg) }))
    .sort((a, b) => a.z - b.z || a.order - b.order)
    .forEach(({ svg }) => {
      const r = svg.getBoundingClientRect();
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.removeAttribute('style');
      clone.removeAttribute('class');
      clone.setAttribute('x', String(r.left - box.left));
      clone.setAttribute('y', String(r.top - box.top));
      clone.setAttribute('width', String(r.width));
      clone.setAttribute('height', String(r.height));
      out.appendChild(clone);
    });
  return out;
};
