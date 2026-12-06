import { prepareTreemap } from '../treemapModel';
import { getVizTheme } from '../../../viz/theme';

const theme = getVizTheme('light');
const rows = [
  { region: 'North', item: 'a', revenue: 10 },
  { region: 'South', item: 'b', revenue: 20 }
];

it('a colorMap pins group colours so they match the other charts; unmapped groups keep their slot', () => {
  const prepared = prepareTreemap(rows, { labelField: 'item', valueField: 'revenue', groupFields: ['region'], colorField: '', dataLimit: 100,
    colorMap: { South: '#c02f2f' } }, theme);
  const fill = (group: string) => prepared.leaves.find(l => l.group === group)!.fill;
  expect(fill('South')).toBe('#c02f2f');
  expect(fill('North')).toBe(theme.categorical[0]);
});

