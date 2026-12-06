/** The legend's category chips can drop their counts or be switched off (toneChips). */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { EventTimelineLegend, toneChipsMode } from '../EventTimelineLegend';
import { getVizTheme } from '../../../viz/theme';

afterEach(cleanup);
const theme = getVizTheme('light');

const draw = (chips?: 'counts' | 'plain' | 'off') =>
  render(
    <EventTimelineLegend
      t={((k: string, o?: any) => o?.defaultValue ?? k) as any}
      theme={theme}
      styled
      chips={chips}
      categories={['late', 'done']}
      colors={new Map()}
      lookOf={c => ({ color: '#c02f2f', level: 'critical', label: c })}
      events={[{ category: 'late' }, { category: 'late' }, { category: 'done' }]}
      hidden={new Set()}
      setHidden={() => undefined}
      markers={[]}
      locale="en"
      timeZone="UTC"
    />
  );

test('counts by default', () => {
  draw();
  expect(screen.getByRole('button', { name: /late/ }).textContent).toContain('2');
});

test('plain chips keep the toggle without a count', () => {
  draw('plain');
  expect(screen.getByRole('button', { name: /late/ }).textContent).toBe('late');
});

test('off removes the chips, the time zone stays', () => {
  draw('off');
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.getByText('UTC')).toBeTruthy();
  expect(toneChipsMode('false')).toBe('off');
  expect(toneChipsMode(undefined)).toBe('counts');
});
