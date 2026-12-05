import React from 'react';
import { render, screen } from '@testing-library/react';
import { ChartFrame } from '../ChartFrame';

const theme: any = { ink: { primary: '#111', muted: '#666', secondary: '#555' }, status: { critical: '#a00' }, grid: '#ddd', surface: '#fff' };
const rows = [{ day: 'Mon', value: 3 }];
const columns = [
  { key: 'day', label: 'Day' },
  { key: 'value', label: 'Value' }
];

it('keeps the automatic summary off the page by default and offers it as the title tooltip', () => {
  render(
    <ChartFrame theme={theme} title="Load per day" summary="7 cells · Total 21" tableColumns={columns} tableRows={rows}>
      <span>plot</span>
    </ChartFrame>
  );
  expect(screen.queryByText('7 cells · Total 21')).toBeNull();
  expect(screen.getByText('Load per day')).toHaveAttribute('title', '7 cells · Total 21');
  expect(screen.getByRole('button', { name: /Table/ })).toBeVisible();
});

it('prints the summary as a line when the author switches it on', () => {
  render(
    <ChartFrame theme={theme} title="Load per day" summary="7 cells · Total 21" showSummary>
      <span>plot</span>
    </ChartFrame>
  );
  expect(screen.getByText('7 cells · Total 21')).toBeVisible();
  expect(screen.getByText('Load per day')).not.toHaveAttribute('title');
});

it('always shows an author-written subtitle, and draws no line for a blank one', () => {
  const ui = render(
    <ChartFrame theme={theme} title="Load" subtitle="Source: plant log" summary="n = 4">
      <span>plot</span>
    </ChartFrame>
  );
  expect(screen.getByText('Source: plant log')).toBeVisible();
  expect(screen.queryByText(/n = 4/)).toBeNull();
  ui.rerender(
    <ChartFrame theme={theme} title="Load" subtitle="   ">
      <span>plot</span>
    </ChartFrame>
  );
  const header = screen.getByText('Load').closest('div')!.parentElement!;
  expect(header.children).toHaveLength(1);
});
