import { Boxes, LayoutDashboard, Terminal } from 'lucide-react';

/**
 * How a step's cost is shown: `badge` is the shared status recipe. `accent` colours a bar down the
 * card's left edge, so severity stays legible while scrolling a long plan.
 */
export const CLASS_STYLE = {
  INSTANT: { label: 'Instant', badge: 'badge-success', accent: 'border-l-green-500' },
  INSTANT_SINCE_PG11: {
    label: 'Instant (PG 11+)', badge: 'badge-success', accent: 'border-l-green-500'
  },
  SCAN: { label: 'Scan', badge: 'badge-info', accent: 'border-l-blue-500' },
  LOCKING: { label: 'Blocks writes', badge: 'badge-warning', accent: 'border-l-amber-500' },
  REWRITE: { label: 'Rewrites the table', badge: 'badge-warning', accent: 'border-l-orange-500' },
  IRREVERSIBLE: { label: 'Destroys data', badge: 'badge-danger', accent: 'border-l-red-600' },
  NOT_IN_PLACE: { label: 'Not a step', badge: 'badge-neutral', accent: 'border-l-purple-500' }
};

/** The chain, shown as a chain: data source → dataset → query → page. */
export const IMPACT_KIND = {
  DATASET: { label: 'dataset', icon: Boxes, indent: 0, tone: 'text-red-600 dark:text-red-400' },
  QUERY: {
    label: 'query', icon: Terminal, indent: 16, tone: 'text-amber-600 dark:text-amber-400'
  },
  PAGE: {
    label: 'page', icon: LayoutDashboard, indent: 32, tone: 'text-blue-600 dark:text-blue-400'
  }
};

/** What a reverse step would really achieve. */
export const REVERSE_STYLE = {
  REVERSIBLE: { label: 'fully reversible', badge: 'badge-success' },
  STRUCTURE_ONLY: { label: 'shape only, data gone', badge: 'badge-danger' },
  MAY_FAIL: { label: 'can be refused', badge: 'badge-warning' },
  NO_WAY_BACK: { label: 'no way back', badge: 'badge-danger' }
};

export const VERDICT_STYLE = {
  UNCLAIMED: { label: 'Nothing claims it', badge: 'badge-neutral', accent: 'border-l-purple-500' },
  DIFFERENT: { label: 'Different', badge: 'badge-warning', accent: 'border-l-amber-500' },
  MISSING: { label: 'Missing there', badge: 'badge-danger', accent: 'border-l-red-500' }
};
