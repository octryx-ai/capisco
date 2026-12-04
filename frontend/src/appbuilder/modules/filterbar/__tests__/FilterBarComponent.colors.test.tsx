/**
 * Colours of the filter bar. The bar coloured its surface with a fixed light value (#f9fafb) and its text
 * with a fixed dark one (#111827), while the caption was the only part coming from the theme
 * (`var(--apb-muted)`, nearly white in dark mode).
 */
import React from 'react';
import { render } from '@testing-library/react';
import { surfaceStyle } from '../../../utils/surface';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'en' } })
}));

// Otherwise the bar fetches the tenant list from the backend.
vi.mock('../../../utils/tenants', () => ({
  useTenants: () => true,
  tenantOptions: () => [{ value: '58', label: 'Example Retail' }],
  tenantError: () => null
}));

import { FilterBarComponent } from '../FilterBarComponent';

/** Relative luminance per WCAG. */
const luminance = (hex: string): number => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) throw new Error(`not a colour: ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]]
    .map(h => parseInt(h, 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (front: string, back: string): number => {
  const a = luminance(front);
  const b = luminance(back);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const widget = {
  component: {
    id: 'tenant-filter',
    type: 'filterbar',
    content: '',
    properties: {
      filters: JSON.stringify([{ name: 'tenant', label: 'Tenant', type: 'select', optionsSource: 'tenants' }]),
      applyLabel: 'Apply'
    }
  },
  editMode: false
} as any;

describe('filter bar takes its colours from the theme', () => {
  test('no fixed light colours left in the styles', () => {
    const { container, unmount } = render(<FilterBarComponent {...widget} />);
    // Fallback values INSIDE var(--x, #hex) are fine: they only apply when the
    // theme is missing. What we look for are hard-coded colours.
    const styles = Array.from(container.querySelectorAll<HTMLElement>('[style]'))
      .map(el => (el.getAttribute('style') || '').toLowerCase().replace(/var\([^)]*\)/g, 'VAR'))
      .join(' | ');

    // Exactly the values that produced the white box and the glaring borders.
    expect(styles).not.toContain('#f9fafb');
    expect(styles).not.toContain('#111827');
    expect(styles).not.toContain('#d1d5db');
    unmount();
  });

  test('surface and text come from the same variables', () => {
    const { container, unmount } = render(<FilterBarComponent {...widget} />);
    const bar = container.firstElementChild as HTMLElement;
    const style = (bar.getAttribute('style') || '').toLowerCase();

    // House rule: whoever sets the background sets the text colour.
    expect(style).toContain('--apb-surface');
    expect(style).toContain('--apb-text');
    unmount();
  });
});

describe("the button's text colour is derived from its surface", () => {
  // The two values of --apb-primary from index.css.
  test.each([
    ['light mode', '#2563eb', false],
    ['dark mode', '#93c5fd', true]
  ])('%s meets the 4.5 standard', (_name, accent, dark) => {
    const style = surfaceStyle(accent as string, dark as boolean);
    expect(contrastRatio(style.color, style.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  test('white text on the dark accent would have failed', () => {
    // The reported state - as evidence that the test measures something.
    expect(contrastRatio('#ffffff', '#93c5fd')).toBeLessThan(2);
  });
});
