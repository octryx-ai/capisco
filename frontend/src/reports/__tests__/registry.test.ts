import { describe, it, expect } from 'vitest';
import '../../appbuilder/modules';
import {
  BODY_BLOCKS, HEADER_FOOTER_BLOCKS, bodyBlock, fixedHeightPx, flowKindOf, headingLevel, hiddenInPrint, DEFAULT_CHART_HEIGHT_PX
} from '../blocks/registry';
import { getComponentModule } from '../../appbuilder/modules/registry';
import { DEFAULT_AVOID_SPLIT } from '../model/defaults';

const breaks = { avoidSplit: DEFAULT_AVOID_SPLIT };
const c = (type: string, extra: Record<string, any> = {}) => ({ id: 'x', type, properties: {}, ...extra } as any);

describe('report block registry', () => {
  it('offers the blocks of the approved mock, each creating App Builder components', () => {
    expect(BODY_BLOCKS.map(b => b.key)).toEqual(['heading', 'text', 'kpis', 'chart', 'table', 'pivot', 'pageBreak', 'toc', 'section']);
    expect(HEADER_FOOTER_BLOCKS.map(b => b.type)).toEqual(
      ['logo', 'logo2', 'title', 'pageNumber', 'period', 'generatedAt', 'tenant', 'confidentiality', 'legal', 'text']);
    for (const def of BODY_BLOCKS) {
      const made = def.create();
      const components = made.component ? [made.component] : made.container!.components;
      components.forEach(component => expect(getComponentModule(component.type), `${def.key} -> ${component.type}`).toBeTruthy());
    }
  });

  it('builds a KPI row as a never-split section of three KPI tiles, a section as a columns container', () => {
    const kpis = bodyBlock('kpis')!.create().container!;
    expect(kpis.layoutType).toBe('columns');
    expect(kpis.components.map(x => x.type)).toEqual(['stat', 'stat', 'stat']);
    expect(kpis.components.map(x => x.column)).toEqual([0, 1, 2]);
    expect(bodyBlock('section')!.create().container!.layoutType).toBe('columns');
  });

  it('gives a new chart its print height and a new table a page query instead of own SQL', () => {
    const chart = bodyBlock('chart')!.create().component!;
    expect(fixedHeightPx(chart)).toBe(DEFAULT_CHART_HEIGHT_PX);
    const table = bodyBlock('table')!.create().component!;
    expect(table.type).toBe('aggrid');
    expect(table.properties?.query).toBe('');
  });

  it('decides how a block behaves at a page end', () => {
    expect(flowKindOf(c('pagebreak'), breaks)).toBe('break');
    expect(flowKindOf(c('toc'), breaks)).toBe('toc');
    expect(flowKindOf(c('aggrid', { properties: { queryName: 'customers' } }), breaks)).toBe('table');
    // a grid with its own SQL cannot be split by rows: drawn as the grid itself
    expect(flowKindOf(c('aggrid'), breaks)).toBe('slice');
    expect(flowKindOf(c('heading'), breaks)).toBe('never');
    expect(flowKindOf(c('chart'), breaks)).toBe('never');
    expect(flowKindOf(c('sunburst'), breaks)).toBe('never');
    expect(flowKindOf(c('text'), breaks)).toBe('slice');
    // "charts never split" off
    expect(flowKindOf(c('sunburst'), { avoidSplit: [] })).toBe('slice');
    // print.avoidSplit on the component wins
    expect(flowKindOf(c('text', { print: { avoidSplit: true } }), breaks)).toBe('never');
    expect(flowKindOf(c('chart', { print: { avoidSplit: false } }), breaks)).toBe('slice');
  });

  it('hides interactive widgets in print unless print.hide says otherwise', () => {
    expect(hiddenInPrint(c('button'))).toBe(true);
    expect(hiddenInPrint(c('filterbar'))).toBe(true);
    expect(hiddenInPrint(c('button', { print: { hide: false } }))).toBe(false);
    expect(hiddenInPrint(c('chart'))).toBe(false);
    expect(hiddenInPrint(c('chart', { print: { hide: true } }))).toBe(true);
  });

  it('reads heading levels written either way', () => {
    expect(headingLevel(c('heading', { properties: { level: 'h1' } }))).toBe(1);
    expect(headingLevel(c('heading', { properties: { level: 3 } }))).toBe(3);
    expect(headingLevel(c('heading'))).toBe(2);
    expect(headingLevel(c('text'))).toBe(0);
  });
});
