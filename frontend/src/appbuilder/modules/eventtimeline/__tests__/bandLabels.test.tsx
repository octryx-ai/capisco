/**
 * A range that starts on 30 December drew "December 2025" into a 50px band and ran it into "January 2026". Each band
 * label now stays inside its band: shortened when it does not fit, left out when not even three letters do.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { AxisLayer } from '../views/AxisLayer';
import { measureText, fitBandLabel } from '../look/measure';
import { DAY } from '../timeScale';

afterEach(cleanup);

const theme = { grid: '#ddd', ink: { secondary: '#555', muted: '#888' }, surface: '#fff', mode: 'light' } as any;
const lo = Date.UTC(2025, 11, 30);
const jan = Date.UTC(2026, 0, 1);
const hi = Date.UTC(2026, 0, 20);
const plotLeft = 0;
const plotW = 500;
const toX = (t: number) => plotLeft + ((t - lo) / (hi - lo)) * plotW;

test('the label of a narrow first month stays inside its band', () => {
  const { container } = render(
    <svg>
      <AxisLayer
        view={{ theme, plotLeft, plotW, lo, toX, timeZone: 'UTC', locale: 'en-GB' }}
        axis={{ ticks: [], bands: [{ start: Date.UTC(2025, 11, 1), end: jan }, { start: jan, end: Date.UTC(2026, 1, 1) }], step: { unit: 'day', count: 1, approx: DAY }, major: { unit: 'month', count: 1, approx: 30 * DAY } }}
        top={20}
        bottom={100}
        bandLabelY={12}
        tickLabelY={30}
        axisY={null}
      />
    </svg>
  );
  const labels = Array.from(container.querySelectorAll('text'));
  const december = labels.find(l => l.textContent?.startsWith('Dec'));
  const january = labels.find(l => l.textContent === 'January 2026')!;
  expect(january).toBeTruthy();
  expect(december?.textContent).not.toBe('December 2025');
  const decemberEnd = Number(december!.getAttribute('x')) + measureText(december!.textContent!, 11, 600);
  expect(decemberEnd).toBeLessThanOrEqual(toX(jan));
});

test('a band too narrow for three letters gets no label', () => {
  expect(fitBandLabel('December 2025', 12, 11, 600)).toBeNull();
  expect(fitBandLabel('January 2026', 200, 11, 600)).toBe('January 2026');
});
