import { afterEach, describe, expect, it, vi } from 'vitest';
import { openUrlAction } from '../OpenUrlAction';

/** An opened tab counts as opened and loses its link back to the page; only a real block is an error. */
describe('open URL action', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports success and cuts the opener when the tab opens', async () => {
    const tab: any = { opener: window };
    const open = vi.fn(() => tab);
    vi.stubGlobal('open', open);
    const result = await openUrlAction({ url: 'https://example.org/challenge' } as any, { globalState: {} } as any, null);
    expect(result.success).toBe(true);
    expect(tab.opener).toBeNull();
  });

  it('reports a blocked popup as an error', async () => {
    vi.stubGlobal('open', vi.fn(() => null));
    await expect(openUrlAction({ url: 'https://example.org' } as any, { globalState: {} } as any, null)).rejects.toThrow(/blocked/);
  });
});
