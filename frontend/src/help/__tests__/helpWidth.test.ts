import { clampHelpWidth, helpWidthKey, maxHelpWidth, readHelpWidth, storeHelpWidth, HELP_WIDTH_DEFAULT, HELP_WIDTH_MIN } from '../helpWidth';

describe('help panel width', () => {
  it('stays between 320 px and 70 % of the window', () => {
    expect(clampHelpWidth(100, 1600)).toBe(HELP_WIDTH_MIN);
    expect(clampHelpWidth(5000, 1600)).toBe(1120);
    expect(clampHelpWidth(600.4, 1600)).toBe(600);
    expect(clampHelpWidth(Number.NaN, 1600)).toBe(HELP_WIDTH_DEFAULT);
    // A window too narrow for 70 % to reach the minimum still gets the minimum.
    expect(maxHelpWidth(400)).toBe(HELP_WIDTH_MIN);
    expect(clampHelpWidth(900, 400)).toBe(HELP_WIDTH_MIN);
  });

  it('is kept per user, and falls back to the default when storage is missing, broken or blocked', () => {
    localStorage.clear();
    expect(helpWidthKey('anna')).toBe('capisco.help.width.anna');
    expect(helpWidthKey(null)).toBe('capisco.help.width');
    storeHelpWidth('k', 640.6);
    expect(readHelpWidth('k')).toBe(641);
    storeHelpWidth('k', null);
    expect(readHelpWidth('k')).toBe(HELP_WIDTH_DEFAULT);
    localStorage.setItem('k', 'wide');
    expect(readHelpWidth('k')).toBe(HELP_WIDTH_DEFAULT);

    const kept = window.localStorage;
    const blocked = () => { throw new Error('blocked'); };
    (window as any).localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    try {
      expect(readHelpWidth('k')).toBe(HELP_WIDTH_DEFAULT);
      expect(() => storeHelpWidth('k', 500)).not.toThrow();
      expect(() => storeHelpWidth('k', null)).not.toThrow();
    } finally {
      (window as any).localStorage = kept;
    }
  });
});
