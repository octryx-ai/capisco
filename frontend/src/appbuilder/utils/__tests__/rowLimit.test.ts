/**
 * The load limit of grid tiles: when a result counts as truncated, and that the limit comes from the environment.
 * All inputs are made up.
 */
import {
  asLimit,
  isTruncated,
  tileLimit,
  rowLimits,
  nextLimit
} from '../rowLimit';

describe('truncated or complete', () => {
  test('a result at the limit with hasMore counts as truncated', () => {
    expect(isTruncated({ hasMore: true, rows: 200, limit: 200 })).toBe(true);
  });

  test('a result below the limit counts as complete', () => {
    // Important in the other direction: otherwise every small table would
    // carry a warning from now on, and the warning becomes meaningless.
    expect(isTruncated({ hasMore: false, rows: 17, limit: 200 })).toBe(false);
  });

  test('exactly at the limit, but the server says "no more" - then not', () => {
    // The server knows the difference between "exactly 200 by chance" and
    // "truncated at 200". Its answer applies, including the no.
    expect(isTruncated({ hasMore: false, rows: 200, limit: 200 })).toBe(false);
  });

  test('without word from the server the exhausted limit counts', () => {
    // An external data source in the viewer answers without hasMore.
    expect(isTruncated({ rows: 500, limit: 500 })).toBe(true);
    expect(isTruncated({ rows: 499, limit: 500 })).toBe(false);
  });

  test('without a limit and without word nothing is claimed', () => {
    expect(isTruncated({ rows: 42, limit: null })).toBe(false);
  });
});

describe("the tile's limit", () => {
  test("the tile's own setting applies", () => {
    expect(tileLimit('250')).toBe(250);
    expect(tileLimit(250)).toBe(250);
  });

  test('without a setting the environment applies', () => {
    expect(tileLimit('', { REACT_APP_TABLE_ROW_LIMIT: '750' })).toBe(750);
    expect(tileLimit(undefined, { REACT_APP_TABLE_ROW_LIMIT: '750' })).toBe(750);
  });

  test('without a setting and without an environment no limit is sent', () => {
    // null means the server caps it. A number invented here would be a
    // second, invisible limit beside the server's.
    expect(tileLimit(undefined, {})).toBeNull();
  });

  test('unusable settings do not become a limit', () => {
    expect(tileLimit('0', {})).toBeNull();
    expect(tileLimit('-5', {})).toBeNull();
    expect(tileLimit('every', {})).toBeNull();
    expect(asLimit('  120  ')).toBe(120);
  });
});

describe('the limit is configurable and takes effect', () => {
  test('factor and ceiling come from the environment', () => {
    const env = {
      REACT_APP_TABLE_ROW_LIMIT_FACTOR: '3',
      REACT_APP_TABLE_ROW_LIMIT_MAX: '900'
    };
    expect(rowLimits(env).factor).toBe(3);
    expect(nextLimit(100, env)).toBe(300);
    // The upper bound caps the step
    expect(nextLimit(500, env)).toBe(900);
  });

  test('at the ceiling there is no next step', () => {
    const env = { REACT_APP_TABLE_ROW_LIMIT_MAX: '900' };
    expect(nextLimit(900, env)).toBeNull();
  });

  test('without a limit of its own there is nothing to raise', () => {
    // Then the server caps it, and the tile cannot overrule it.
    expect(nextLimit(null)).toBeNull();
  });

  test('a factor of 1 would make no progress and is rejected', () => {
    expect(rowLimits({ REACT_APP_TABLE_ROW_LIMIT_FACTOR: '1' }).factor).toBeGreaterThan(1);
  });

  test('the fallbacks apply when the environment says nothing', () => {
    const fallback = rowLimits({});
    expect(fallback.defaultLimit).toBeNull();
    expect(fallback.factor).toBeGreaterThan(1);
    expect(fallback.maximum).toBeGreaterThan(0);
  });
});
