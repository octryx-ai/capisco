export interface SpanRow {
  span_id: string;
  parent_span_id: string;
  service: string;
  name: string;
  offset_ms: number;
  duration_ms: number;
  status?: string;
  status_message?: string;
  kind?: string;
  trace_id?: string;
  time?: string;
  attributes?: unknown;
  resource?: unknown;
}

export interface PlacedSpan extends SpanRow {
  depth: number;
  end: number;
}

/** Spans in tree order (parent before its children, children by start) with their depth; orphans start new roots. */
export const placeSpans = (rows: SpanRow[]): PlacedSpan[] => {
  const spans = rows.map((r) => ({ ...r, offset_ms: Number(r.offset_ms) || 0, duration_ms: Number(r.duration_ms) || 0 }));
  const ids = new Set(spans.map((s) => s.span_id));
  const children = new Map<string, SpanRow[]>();
  const roots: SpanRow[] = [];
  spans.forEach((s) => {
    if (s.parent_span_id && ids.has(s.parent_span_id) && s.parent_span_id !== s.span_id) {
      const list = children.get(s.parent_span_id) || [];
      list.push(s);
      children.set(s.parent_span_id, list);
    } else {
      roots.push(s);
    }
  });
  const byStart = (a: SpanRow, b: SpanRow) => a.offset_ms - b.offset_ms;
  const out: PlacedSpan[] = [];
  const seen = new Set<string>();
  const walk = (s: SpanRow, depth: number) => {
    if (seen.has(s.span_id) || out.length > 5000) return;
    seen.add(s.span_id);
    out.push({ ...s, depth, end: s.offset_ms + s.duration_ms });
    (children.get(s.span_id) || []).sort(byStart).forEach((c) => walk(c, depth + 1));
  };
  roots.sort(byStart).forEach((r) => walk(r, 0));
  return out;
};

/**
 * The critical path: from each root, the child that ends last, repeated down the tree. These spans decided how long
 * the trace took.
 */
export const criticalPath = (spans: PlacedSpan[]): Set<string> => {
  const children = new Map<string, PlacedSpan[]>();
  spans.forEach((s) => {
    if (s.depth > 0) {
      const list = children.get(s.parent_span_id) || [];
      list.push(s);
      children.set(s.parent_span_id, list);
    }
  });
  const path = new Set<string>();
  spans.filter((s) => s.depth === 0).forEach((root) => {
    let at: PlacedSpan | undefined = root;
    while (at && !path.has(at.span_id)) {
      path.add(at.span_id);
      const next: PlacedSpan[] = children.get(at.span_id) || [];
      at = next.length ? next.reduce((a, b) => (b.end > a.end ? b : a)) : undefined;
    }
  });
  return path;
};

const PALETTE = ['#2d72d2', '#238551', '#c87619', '#7961db', '#147eb3', '#d1980b', '#c22762', '#29a634', '#9d3f9d', '#00a396'];

/** One colour per service of a trace, in the order they first appear, so no two services of a trace share one. */
export const serviceColors = (services: string[]): Map<string, string> =>
  new Map([...new Set(services)].map((s, i) => [s, PALETTE[i % PALETTE.length]]));

/** A stable colour per service name, for places that show one service at a time. */
export const serviceColor = (service: string): string => {
  let h = 0;
  for (let i = 0; i < service.length; i++) h = (h * 31 + service.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

export const isError = (status?: string) => /^(error|err|2)$/i.test(String(status || ''));

/** "850 µs", "12.4 ms", "3.20 s". */
export const durationText = (ms: number): string => {
  if (ms < 1) return `${Math.round(ms * 1000)} µs`;
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
};
