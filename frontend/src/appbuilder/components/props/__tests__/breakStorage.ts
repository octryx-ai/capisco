import { vi } from 'vitest';

/** Makes browser storage throw on every access (private mode, blocked site data, quota). */
export const breakStorage = () => {
  const target = typeof Storage !== 'undefined' && window.localStorage instanceof Storage ? Storage.prototype : window.localStorage;
  vi.spyOn(target, 'getItem').mockImplementation(() => { throw new Error('denied'); });
  vi.spyOn(target, 'setItem').mockImplementation(() => { throw new Error('quota'); });
};
