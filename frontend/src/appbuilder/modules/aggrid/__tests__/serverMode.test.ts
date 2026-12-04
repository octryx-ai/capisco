/**
 * When a grid tile works server-side. The rule this pins down is the whole point of the change: it is the
 * SIZE of the result that decides, not a preference.
 */
import { describe, it, expect } from 'vitest';
import { ServerMode, readServerMode, serverSideNow, countBudgetMs } from '../utils/serverMode';

describe('what the author configured', () => {
  it('treats a tile with no setting as automatic', () => {
    expect(readServerMode(undefined)).toBe(ServerMode.AUTO);
    expect(readServerMode(null)).toBe(ServerMode.AUTO);
    expect(readServerMode('')).toBe(ServerMode.AUTO);
  });

  /**
   * The two values that were stored before there was a third one. A tile
   * someone ticked has to keep behaving exactly as it did - that is the
   * difference between a new default and a silent change to existing pages.
   */
  it('keeps the meaning of the values stored so far', () => {
    expect(readServerMode('true')).toBe(ServerMode.ALWAYS);
    expect(readServerMode('false')).toBe(ServerMode.NEVER);
  });

  it('reads the three values it writes itself', () => {
    expect(readServerMode('auto')).toBe(ServerMode.AUTO);
    expect(readServerMode('always')).toBe(ServerMode.ALWAYS);
    expect(readServerMode('never')).toBe(ServerMode.NEVER);
  });

  /**
   * Anything unreadable becomes AUTO rather than ALWAYS. AUTO is the safe
   * end: until the tile has measured that it is above its limit it behaves
   * exactly like today, so a typo in a stored layout cannot turn a page's
   * every tile into two queries.
   */
  it('falls back to automatic on a value it does not know', () => {
    expect(readServerMode('vielleicht')).toBe(ServerMode.AUTO);
    expect(readServerMode(7)).toBe(ServerMode.AUTO);
  });
});

describe('the size decides, not the opinion', () => {
  it('leaves a tile under its limit in the browser', () => {
    expect(serverSideNow(ServerMode.AUTO, false)).toBe(false);
  });

  it('moves a tile above its limit to the server', () => {
    expect(serverSideNow(ServerMode.AUTO, true)).toBe(true);
  });

  it('honours "always" even under the limit', () => {
    expect(serverSideNow(ServerMode.ALWAYS, false)).toBe(true);
  });

  /**
   * The escape hatch has to hold. An author who turned it off keeps it off,
   * however large the result turns out to be - otherwise "never" would be a
   * suggestion rather than a setting.
   */
  it('honours "never" even above the limit', () => {
    expect(serverSideNow(ServerMode.NEVER, true)).toBe(false);
  });
});

describe('the budget for the total-count query', () => {
  it('has a default so nothing depends on the environment being set', () => {
    expect(countBudgetMs({})).toBe(1000);
  });

  it('takes the value from the environment', () => {
    expect(countBudgetMs({ REACT_APP_TABLE_COUNT_BUDGET_MS: '250' })).toBe(250);
  });

  it('ignores a value that is not a positive number', () => {
    expect(countBudgetMs({ REACT_APP_TABLE_COUNT_BUDGET_MS: 'bald' })).toBe(1000);
    expect(countBudgetMs({ REACT_APP_TABLE_COUNT_BUDGET_MS: '0' })).toBe(1000);
    expect(countBudgetMs({ REACT_APP_TABLE_COUNT_BUDGET_MS: '-5' })).toBe(1000);
  });
});
