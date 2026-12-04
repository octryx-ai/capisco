/**
 * The header switch and the notice: visible state, locked when mandatory, and the switch asks the
 * server - the browser never decides itself whether data is masked.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, o?: any) => (typeof o === 'string' ? o : o?.defaultValue ?? _k) })
}));

const { state, setMasking } = vi.hoisted(() => ({
  state: { current: { active: false, mandatory: false, defaultOn: false, preference: null as boolean | null } },
  setMasking: vi.fn(async () => undefined)
}));
vi.mock('../maskingState', () => ({
  useMaskingState: () => state.current,
  setMasking
}));

import PiiMaskingToggle from '../PiiMaskingToggle';
import PiiMaskingNotice from '../PiiMaskingNotice';

describe('PiiMaskingToggle', () => {
  beforeEach(() => { setMasking.mockClear(); });

  it('off: an unobtrusive switch that asks the server to mask', () => {
    state.current = { active: false, mandatory: false, defaultOn: false, preference: null };
    render(<PiiMaskingToggle />);
    const toggle = screen.getByTestId('pii-masking-toggle');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(setMasking).toHaveBeenCalledWith(true);
  });

  it('on: reads as a badge so masked values are not taken for missing data; switching off asks the server', () => {
    state.current = { active: true, mandatory: false, defaultOn: false, preference: true };
    render(<PiiMaskingToggle />);
    const toggle = screen.getByTestId('pii-masking-toggle');
    expect(toggle.textContent).toContain('Personal data masked');
    fireEvent.click(toggle);
    expect(setMasking).toHaveBeenCalledWith(false);
  });

  it('mandatory: locked - a click does not even ask', () => {
    state.current = { active: true, mandatory: true, defaultOn: false, preference: false };
    render(<PiiMaskingToggle />);
    const toggle = screen.getByTestId('pii-masking-toggle');
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    expect(toggle.getAttribute('title')).toContain('mandatory');
    fireEvent.click(toggle);
    expect(setMasking).not.toHaveBeenCalled();
  });

  it('nobody signed in: no switch', () => {
    render(<PiiMaskingToggle enabled={false} />);
    expect(screen.queryByTestId('pii-masking-toggle')).toBeNull();
  });
});

describe('PiiMaskingNotice', () => {
  it('stands above the page while masking is on, and only then', () => {
    state.current = { active: true, mandatory: false, defaultOn: false, preference: true };
    const { unmount } = render(<PiiMaskingNotice />);
    expect(screen.getByTestId('pii-masking-notice').textContent).toContain('Personal data is masked');
    unmount();
    state.current = { active: false, mandatory: false, defaultOn: false, preference: false };
    render(<PiiMaskingNotice />);
    expect(screen.queryByTestId('pii-masking-notice')).toBeNull();
  });
});
