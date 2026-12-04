/** The switch's state comes from the server and is changed there; the page reloads so no unmasked value stays. */
const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('axios', () => ({ default: { get, put } }));

import { fetchMaskingState, setMasking, MASKING_CHANGED } from '../maskingState';

describe('maskingState', () => {
  it('reads the state from the server', async () => {
    get.mockResolvedValueOnce({ data: { active: true, mandatory: true, defaultOn: false, preference: null } });
    const s = await fetchMaskingState();
    expect(s.active).toBe(true);
    expect(s.mandatory).toBe(true);
    expect(get.mock.calls[0][0]).toMatch(/\/api\/privacy\/me$/);
  });

  it('switching asks the server, announces the new state and reloads the page', async () => {
    put.mockResolvedValueOnce({ data: { active: true, mandatory: false, defaultOn: false, preference: true } });
    const reload = vi.fn();
    const heard: unknown[] = [];
    document.addEventListener(MASKING_CHANGED, e => heard.push((e as CustomEvent).detail));
    await setMasking(true, reload);
    expect(put.mock.calls[0][1]).toEqual({ masked: true });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(heard).toHaveLength(1);
  });

  it('a refused switch (mandatory) does not reload', async () => {
    put.mockRejectedValueOnce({ response: { status: 403 } });
    const reload = vi.fn();
    await expect(setMasking(false, reload)).rejects.toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
  });
});
