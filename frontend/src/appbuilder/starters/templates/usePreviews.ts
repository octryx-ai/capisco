import { useEffect, useRef, useState } from 'react';
import type { ChartResult } from '../../chartquery/types';
import { currentPageId, previewChart } from '../../chartquery/api';
import { resolveChartValues } from '../../chartquery/chartQueryBindings';
import type { ChartParams } from '../../chartquery/chartQueryBindings';
import type { PageFiltersDef } from '../../pagefilters/model';
import { publishedValues } from '../../pagefilters/model';
import type { PreviewRows } from '../../components/widgeteditor/panes/TilePreview';
import type { BuiltTile } from './build';

const DEBOUNCE_MS = 500;
const SINGLE = /^\s*\$\{filter\.([^}]+)\}\s*$/;

/**
 * The page values a tile's description sends in the preview. A header that is only planned (a new page) is not on
 * the page yet, so its values come from its definition (the default range, no filter chosen); everything else as the
 * page would send it.
 */
export const previewValues = (params: ChartParams, planned: PageFiltersDef | null): Record<string, unknown> => {
  const own = planned ? publishedValues(planned, { values: {} }) : {};
  const out: Record<string, unknown> = {};
  const rest: ChartParams = {};
  for (const [key, template] of Object.entries(params || {})) {
    const m = typeof template === 'string' ? SINGLE.exec(template) : null;
    if (m && planned && m[1] in own) {
      if (own[m[1]]) out[key] = own[m[1]];
    } else rest[key] = template;
  }
  return { ...resolveChartValues(rest, (window as any).capiscoSelectedRow), ...out };
};

/** A tile's place in the preview, stable while answers change (tile ids are new on every build). */
export const previewKey = (tiles: BuiltTile[], index: number): string => {
  const tile = tiles[index];
  return `${tile.templateId}:${tiles.slice(0, index).filter(t => t.templateId === tile.templateId).length}`;
};

/**
 * Live preview of every tile a template adds, through POST /chart/preview (ADMIN or EDIT on the page - the server
 * decides and applies tenant filter and masking as for any chart). Debounced; a new set of tiles cancels the old runs.
 */
export const usePreviews = (tiles: BuiltTile[], planned: PageFiltersDef | null): Record<string, PreviewRows> => {
  const [rows, setRows] = useState<Record<string, PreviewRows>>({});
  const key = JSON.stringify(tiles.map((t, i) => [previewKey(tiles, i), t.query.datasetId, t.query.chart, t.query.params]).concat([planned as any]));
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    const abort = new AbortController();
    const ready = tiles.map((tile, i) => ({ tile, id: previewKey(tiles, i) })).filter(x => !x.tile.built.problems.length);
    setRows(prev => Object.fromEntries(ready.map(({ id }) => [id, { ...(prev[id] || { rows: [] }), loading: true, error: null }])));
    const timer = setTimeout(() => {
      for (const { tile, id } of ready) {
        previewChart(
          {
            datasetId: Number(tile.query.datasetId),
            chart: tile.query.chart!,
            values: previewValues(tile.query.params || {}, planned),
            pageId: currentPageId()
          },
          abort.signal
        )
          .then((result: ChartResult) => {
            if (mine !== seq.current) return;
            setRows(prev => ({
              ...prev,
              [id]: {
                rows: result.rows,
                columns: result.columns,
                truncated: result.truncated,
                range: result.range ?? null,
                executionTimeMs: result.executionTimeMs
              }
            }));
          })
          .catch(e => {
            if (mine !== seq.current || abort.signal.aborted) return;
            setRows(prev => ({ ...prev, [id]: { rows: [], error: e instanceof Error ? e.message : String(e) } }));
          });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key]);
  return rows;
};
