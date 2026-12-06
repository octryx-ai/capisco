/** The line under the gauge (status, utilisation, limit) can be switched off with legendLine 'false'. */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { GaugeComponent } from '../GaugeComponent';
import { getVizTheme } from '../../../viz/theme';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_m, n) => String(o?.[n] ?? '')), i18n: { language: 'en' } })
}));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
afterEach(cleanup);

const draw = (extra: Record<string, unknown>) =>
  render(<GaugeComponent component={{ id: 'g', type: 'gauge', content: 'Load', properties: { value: '40', max: '100', ...extra } } as any} editMode={false} />);

test('shows the legend line by default', () => {
  draw({});
  expect(screen.getByText(/Limit/)).toBeTruthy();
});

test("legendLine 'false' hides it", () => {
  draw({ legendLine: 'false' });
  expect(screen.queryByText(/Limit/)).toBeNull();
});
