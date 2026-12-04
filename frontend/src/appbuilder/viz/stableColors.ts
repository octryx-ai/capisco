/**
 * One colour per series value across all charts of a page (colorScheme=stable): the slot comes from an FNV-1a hash of
 * the text, the next free slot on collision (kept for the page's lifetime), and the shared hash slot when all are
 * taken. A maintained mapping list (mappingListId) remains the way to fix a colour per code.
 */

const scopes = new Map<string, Map<string, number>>();

/** FNV-1a, 32 bit. Small, fast, well spread for short texts. */
export const hashText = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/**
 * Palette slot for a value within a page.
 * @param scope page key (page id); charts of the same page share their slots
 * @param slots palette length (the slots of a scope are counted per length)
 */
export const stableSlot = (scope: string, value: string, slots: number): number => {
  if (slots <= 0) return 0;
  const key = `${scope}|${slots}`;
  let taken = scopes.get(key);
  if (!taken) {
    taken = new Map();
    scopes.set(key, taken);
  }
  const known = taken.get(value);
  if (known !== undefined) return known;
  const first = hashText(value) % slots;
  const used = new Set(taken.values());
  let slot = first;
  for (let i = 0; i < slots; i++) {
    const candidate = (first + i) % slots;
    if (!used.has(candidate)) {
      slot = candidate;
      break;
    }
  }
  taken.set(value, slot);
  return slot;
};

/** Forget the assignments of a page (page change, tests). Without a scope: all. */
export const resetStableColors = (scope?: string): void => {
  if (scope === undefined) {
    scopes.clear();
    return;
  }
  Array.from(scopes.keys()).filter((k) => k.startsWith(`${scope}|`)).forEach((k) => scopes.delete(k));
};
