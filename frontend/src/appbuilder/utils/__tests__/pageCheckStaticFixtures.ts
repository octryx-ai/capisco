import { checkStatic, type Environment } from '../pageCheckStatic';

/*
 * Every layout in the static-check tests is invented: the PLATFORM is checked, not any installation's content.
 * Each rule gets a case that fires it and one that almost does and must stay silent - the second matters more.
 */

/** Shorthand for a layout with exactly these tiles. */
export const page = (...tiles: unknown[]) => ({
  version: '1.0',
  containers: [{ id: 'c1', type: 'container', components: tiles }]
});

export const rules = (layout: unknown, environment?: Environment) =>
  checkStatic(layout, environment).map(f => f.rule);

/** A grid tile - it sends the page's row selection. */
export const grid = (props: Record<string, unknown> = {}) => ({
  id: 'grid',
  type: 'aggrid',
  content: 'All Tickets',
  dataset: '7',
  properties: { query: 'SELECT eventid, status FROM tickets', ...props }
});
