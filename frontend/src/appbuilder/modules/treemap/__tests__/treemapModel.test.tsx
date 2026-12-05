/**
 * The treemap grouped one level only and coloured by group, so a region → line → asset hierarchy or a "how good"
 * colour needed another chart. Groups now nest up to three levels and a colorField colours by value.
 */
import { OTHER, groupFieldsOf, prepareTreemap } from '../treemapModel';
import { getVizTheme } from '../../../viz/theme';
import { sequentialStep } from '../../../viz';

const theme = getVizTheme('light');
const ROWS = [
  { region: 'North', line: 'L1', asset: 'A-1', output: 50, scrap: 0.02 },
  { region: 'North', line: 'L1', asset: 'A-2', output: 30, scrap: 0.08 },
  { region: 'North', line: 'L2', asset: 'A-3', output: 20, scrap: 0.05 },
  { region: 'South', line: 'L3', asset: 'A-4', output: 40, scrap: null }
];
const fields = { labelField: 'asset', valueField: 'output', groupFields: ['region', 'line'], colorField: '', dataLimit: 100 };

test('group columns nest outermost first, at most three', () => {
  expect(groupFieldsOf(' region, line ,asset,extra')).toEqual(['region', 'line', 'asset']);
  const { data } = prepareTreemap(ROWS, fields, theme);
  expect(data.map(n => n.name)).toEqual(['North', 'South']);
  expect(data[0].children!.map(n => n.name)).toEqual(['L1', 'L2']);
  expect(data[0].children![0].children!.map(n => [n.name, n.value, n.path])).toEqual([
    ['A-1', 50, ['North', 'L1']],
    ['A-2', 30, ['North', 'L1']]
  ]);
});

test('a colour field colours on a sequential scale, a missing value is de-emphasised', () => {
  const { leaves, colorRange } = prepareTreemap(ROWS, { ...fields, colorField: 'scrap' }, theme);
  expect(colorRange).toEqual({ lo: 0.02, hi: 0.08 });
  const fill = (asset: string) => leaves.find(l => l.label === asset)!.fill;
  expect(fill('A-1')).toBe(sequentialStep(theme, 0));
  expect(fill('A-2')).toBe(sequentialStep(theme, 1));
  expect(fill('A-4')).toBe(theme.deemphasis);
});

test('more than eight top-level groups bundle the smallest into Other, keeping the lower levels', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ region: `R${i}`, line: `L${i}`, asset: `A-${i}`, output: 100 - i }));
  const { leaves, droppedGroups } = prepareTreemap(rows, fields, theme);
  expect(droppedGroups).toBe(2);
  expect(leaves.find(l => l.label === 'A-9')!.path).toEqual([OTHER, 'L9']);
});
