import { readableGrowth } from '../graphReadableFit';
import { captionOptions, graphStylesheet } from '../graphStyle';
import { getVizTheme } from '../../../viz/theme';

const lightTheme = getVizTheme('light');

describe('readable auto-fit', () => {
  it('grows nodes of a mid-sized graph that the fit zoomed far out', () => {
    expect(readableGrowth(0.5, 50)).toBe(1.7);
    expect(readableGrowth(0.3, 50)).toBe(1.8);
  });
  it('leaves readable fits and large graphs alone', () => {
    expect(readableGrowth(1, 50)).toBe(1);
    expect(readableGrowth(0.4, 400)).toBe(1);
    expect(readableGrowth(Number.NaN, 50)).toBe(1);
  });
});

describe('node captions', () => {
  it('takes size and width from the properties, within bounds', () => {
    expect(captionOptions('14', '160', 'outline')).toEqual({ captionSize: 14, captionWidth: 160 });
    expect(captionOptions('99', '5', 'outline')).toEqual({ captionSize: 24, captionWidth: 40 });
    expect(captionOptions('', undefined, 'outline')).toEqual({ captionSize: undefined, captionWidth: undefined });
  });
  it('grows the style default with the nodes after a readable fit', () => {
    expect(captionOptions('', '', 'outline', 1.5)).toEqual({ captionSize: 17, captionWidth: 165 });
  });
  it('reaches the stylesheet of every style; the focus ring reads the node colour', () => {
    const base = { curve: 'straight' as const, nodeLabels: true, edgeLabels: true, focusColor: '#123456', large: false, captionSize: 15, captionWidth: 200 };
    for (const preset of ['classic', 'outline'] as const) {
      const rules = graphStylesheet(lightTheme, { ...base, preset });
      const nodeRules = rules.filter(r => r.selector === 'node');
      const last = nodeRules[nodeRules.length - 1].style;
      expect(nodeRules.some(r => r.style['font-size'] === 15)).toBe(true);
      expect(nodeRules.some(r => r.style['text-max-width'] === '200px')).toBe(true);
      expect(last).toBeTruthy();
      const focus = rules.filter(r => r.selector === 'node.apb-graph-focus').map(r => JSON.stringify(r.style)).join(' ');
      expect(focus).toContain('data(focusColor)');
    }
  });
});
