// Extends the assertions with the DOM variants (toBeInTheDocument and friends).
import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Older tests use jest.fn()/jest.spyOn(), so `jest` points at Vitest's equivalent interface. jest.mock/unmock throw
// instead, because Vitest only hoists `vi.mock` above the imports and a late mock would silently mock nothing.
const notLifted = ['mock', 'unmock'];
globalThis.jest = new Proxy(vi, {
  get(target, name) {
    if (notLifted.includes(name)) {
      throw new Error(
        `jest.${String(name)}() has no effect here - write vi.${String(name)}(). `
        + 'Only "vi." is hoisted above the imports; values for the factory come from vi.hoisted().'
      );
    }
    return Reflect.get(target, name, target);
  }
});

// jsdom does not provide matchMedia; components that react to screen width or
// colour scheme would otherwise hit an error on mount.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false
  });
}

// jsdom provides no localStorage here. The store puts its draft down locally
// and the tests use it to clean up between cases - without that storage they
// already break during the clean-up.
if (!window.localStorage) {
  const mockStore = new Map();
  const store = {
    getItem: (k) => (mockStore.has(k) ? mockStore.get(k) : null),
    setItem: (k, v) => mockStore.set(k, String(v)),
    removeItem: (k) => mockStore.delete(k),
    clear: () => mockStore.clear(),
    key: (i) => [...mockStore.keys()][i] ?? null,
    get length() { return mockStore.size; }
  };
  Object.defineProperty(window, 'localStorage', { value: store, writable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: store, writable: true });
}
