import { paletteColors, paletteTheme, sequentialRamp } from '../widgetPalette';
import { getVizTheme, sequentialStep } from '../theme';
import { valueColor } from '../../modules/vizkit/colors';
import { outlineBasemapCss, mapBackground } from '../../modules/geomap/layers/basemapStyle';

const light = getVizTheme('light');
const dark = getVizTheme('dark');

describe('a widget palette', () => {
  it('a name sets a single-hue ramp from the surface side to a strong tone', () => {
    const ramp = sequentialRamp('red', light)!;
    expect(ramp).toHaveLength(13);
    expect(ramp[0]).not.toBe(light.sequential[0]);
    const themed = paletteTheme(light, 'red');
    expect(sequentialStep(themed, 1)).toBe(ramp[12]);
    expect(themed.categorical).toEqual(light.categorical);
  });

  it('accent follows the page palette and dark mode starts dark', () => {
    const page = { ...light, categorical: ['#b42318', '#526984'] };
    expect(sequentialRamp('accent', page)).toEqual(sequentialRamp('#b42318', page));
    const darkRamp = sequentialRamp('green', dark)!;
    expect(parseInt(darkRamp[0].slice(1, 3), 16)).toBeLessThan(parseInt(darkRamp[12].slice(1, 3), 16));
  });

  it('a list sets the category colours and a ramp through them', () => {
    const themed = paletteTheme(light, '#1c7a52, #eda100,#c02f2f');
    expect(themed.categorical).toEqual(['#1c7a52', '#eda100', '#c02f2f']);
    expect(themed.sequential[0]).toBe('#1c7a52');
    expect(themed.sequential[12]).toBe('#c02f2f');
  });

  it('nothing readable keeps the theme', () => {
    expect(paletteTheme(light, '')).toBe(light);
    expect(paletteTheme(light, 'blue')).toBe(light);
    expect(paletteTheme(light, 'url(javascript:x)')).toBe(light);
    expect(paletteColors('#12g, #abc')).toEqual(['#aabbcc']);
  });
});

describe('a colour map', () => {
  it('pins a value to a colour or status token, other values keep their slot', () => {
    const map = { Bearing: 'critical', Planned: '#526984' };
    expect(valueColor(light, map, 'Bearing', 0)).toBe(light.status.critical);
    expect(valueColor(light, map, 'Planned', 0)).toBe('#526984');
    expect(valueColor(light, map, 'Other', 2)).toBe(light.categorical[2]);
  });
});

describe('the outline basemap', () => {
  it('draws land, borders and background from the page map tokens with the chart theme as fallback', () => {
    const css = outlineBasemapCss('.apb-geo-points', light);
    expect(css).toContain('.apb-geo-points .leaflet-apb-basemap-pane path');
    expect(css).toContain(`fill:var(--apb-map-land, ${light.grid})`);
    expect(css).toContain(`stroke:var(--apb-map-stroke, ${light.surface})`);
    expect(mapBackground(light)).toBe(`var(--apb-map-bg, ${light.plane})`);
  });
});
