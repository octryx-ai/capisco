import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { formatValue } from '../contentViewTablePresentation';
import { ProgressRenderer } from '../renderers/ProgressRenderer';
import { FormattingOptionsSection } from '../properties/sections/FormattingOptionsSection';

const timestamp = { id: 'timestamp', name: 'timestamp', valueType: 'timestamp' as const };

describe('detail scalar rendering', () => {
  test('ISO timestamps agree with Unix seconds and milliseconds rather than parsing the year', async () => {
    const iso = '2026-10-08T07:12:00.000Z';
    const epoch = Date.parse(iso);
    // Without a configured locale the value follows the UI language (English in the tests).
    const expected = new Date(epoch).toLocaleString('en-US');
    expect(await formatValue(iso, timestamp, {})).toBe(expected);
    expect(await formatValue(String(epoch), timestamp, {})).toBe(expected);
    expect(await formatValue(String(epoch / 1000), timestamp, {})).toBe(expected);
    expect(await formatValue('0', timestamp, {})).toBe(new Date(0).toLocaleString('en-US'));
    expect(await formatValue('', timestamp, {})).toBe('');
  });

  test('invalid timestamps do not produce an invented date', async () => {
    expect(await formatValue('not-a-date', timestamp, {})).toBe('');
  });

  test.each([0, 72, 100])('a literal score %s keeps its value and a visible scale', value => {
    const { container } = render(<ProgressRenderer value={String(value)} data={{}}
      formatting={{ min: 0, max: 100, display: 'value', startColor: '#2563eb', endColor: '#2563eb' }} />);
    expect(container.textContent).toBe(`${value} / 100`);
    expect((container.firstChild as HTMLElement).style.minWidth).toBe('80px');
    expect(container.firstElementChild?.firstElementChild?.firstElementChild).toHaveStyle({ width: `${value}%` });
  });

  test('the editor writes the scale display to the variable the renderer reads', () => {
    const update = vi.fn();
    const { getByLabelText } = render(<FormattingOptionsSection row={{ id: 'score', label: 'Score',
      variables: [{ id: 'score-value', name: 'score', valueType: 'progress', formatting: { progress: { min: 0, max: 100 } } }],
      formatting: {} }} onUpdateRow={update} getValueTypes={() => []} />);
    fireEvent.change(getByLabelText('Value display'), { target: { value: 'value' } });
    expect(update.mock.calls[0][0].variables[0].formatting.progress).toEqual({ min: 0, max: 100, display: 'value' });
  });

  test('missing scores have no fabricated zero bar; legacy percentage display remains', () => {
    const empty = render(<ProgressRenderer value="" data={{}} />);
    expect(empty.container.querySelector('div')).toBeNull();
    const legacy = render(<ProgressRenderer value="72" data={{}} />);
    expect(legacy.container.textContent).toBe('72.0%');
  });
});
