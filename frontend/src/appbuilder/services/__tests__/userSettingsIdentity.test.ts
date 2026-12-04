import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { userSettingsService } from '../UserSettingsService';
vi.mock('../../utils/backend', () => ({ getBackendUrl: () => '/apps/test', getAuthHeaders: () => ({ Authorization: localStorage.getItem('auth_token') }) }));
const reply = (name: string) => ({
  ok: true,
  json: async () => ({ success: true, data: [{ settingName: name, settingValue: '{"columnOrder":["case"],"hiddenColumns":[],"columnWidths":{"case":277}}' }] })
});
const identity = (id: string) => {
  localStorage.setItem('auth_token', `Bearer ${id}`);
  localStorage.setItem('user_data', JSON.stringify({ id, roles: ['USER'] }));
};
beforeEach(() => {
  localStorage.clear();
  userSettingsService.clearCache();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());
it('persists private column preferences through the existing USER table endpoint', async () => {
  identity('A');
  fetch.mockResolvedValue(reply('Private'));
  const settings = { columnOrder: ['case'], hiddenColumns: [], columnWidths: { case: 277 } };
  await userSettingsService.saveTableSetting(78, 'grid', 'Private', settings);
  expect(fetch).toHaveBeenCalledWith(
    '/apps/test/api/user-settings/pages/78/components/grid/table',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ settingName: 'Private', settingValue: settings }) })
  );
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settings.columnWidths.case).toBe(277);
});
it('does not reuse cached preferences after account, token, role or logout changes', async () => {
  identity('A');
  fetch.mockResolvedValue(reply('A'));
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settingName).toBe('A');
  identity('B');
  fetch.mockResolvedValue(reply('B'));
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settingName).toBe('B');
  localStorage.setItem('user_data', JSON.stringify({ id: 'B', roles: ['USER', 'ADMIN'] }));
  await userSettingsService.getTableSettings(78, 'grid');
  localStorage.clear();
  fetch.mockResolvedValue(reply('Public'));
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settingName).toBe('Public');
  expect(fetch).toHaveBeenCalledTimes(4);
});
it('rejects an earlier in-flight response after identity changes without caching it for the next user', async () => {
  identity('A');
  let resolve!: (r: any) => void;
  fetch.mockReturnValueOnce(
    new Promise(r => {
      resolve = r;
    })
  );
  const old = userSettingsService.getTableSettings(78, 'grid');
  identity('B');
  fetch.mockResolvedValue(reply('B'));
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settingName).toBe('B');
  resolve(reply('A'));
  await expect(old).rejects.toThrow('signed-in user changed');
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settingName).toBe('B');
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('creates both private records and reloads them by the same view name', async () => {
  identity('USER');
  const saved: any[] = [];
  fetch.mockImplementation(async (url: any, options: any = {}) => {
    const kind = String(url).endsWith('/filters') ? 'FILTER' : 'TABLE';
    if (options.method === 'POST') {
      const data = JSON.parse(options.body);
      saved.push({ kind, ...data });
      return { ok: true, json: async () => ({ success: true }) } as any;
    }
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: saved.filter(r => r.kind === kind).map(r => ({ settingName: r.settingName, settingValue: JSON.stringify(r.settingValue) }))
      })
    } as any;
  });
  const view = { columnOrder: ['customer', 'case'], hiddenColumns: [], columnWidths: { customer: 277 } };
  await userSettingsService.savePrivateView(78, 'grid', 'My view', [], view);
  expect(saved.map(r => r.kind)).toEqual(['FILTER', 'TABLE']);
  expect(saved[0].shared).toBe(false);
  userSettingsService.clearCache();
  expect((await userSettingsService.getFilterSets(78, 'grid'))[0].settingName).toBe('My view');
  expect((await userSettingsService.getTableSettings(78, 'grid'))[0].settings).toEqual(view);
});
it.each(['FILTER', 'TABLE'])('never reports success when the %s part of a new private view fails', async failure => {
  identity('USER');
  fetch.mockImplementation(async (url: any) =>
    String(url).endsWith(failure === 'FILTER' ? '/filters' : '/table')
      ? ({ ok: false, status: 503, statusText: 'Unavailable', text: async () => '' } as any)
      : ({ ok: true, json: async () => ({ success: true }) } as any)
  );
  await expect(userSettingsService.savePrivateView(78, 'grid', 'My view', [], {})).rejects.toThrow('503');
});
it.each(['FILTER', 'TABLE'])('invalidates an earlier %s prefetch before reloading a saved view', async kind => {
  identity('USER');
  let finishOld!: (r: any) => void;
  let finishFresh!: (r: any) => void;
  fetch.mockReturnValueOnce(
    new Promise(r => {
      finishOld = r;
    })
  );
  const read = () => (kind === 'FILTER' ? userSettingsService.getFilterSets(78, 'grid') : userSettingsService.getTableSettings(78, 'grid'));
  const old = read();
  const rejected = expect(old).rejects.toThrow('saved views changed');
  fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) });
  if (kind === 'FILTER') await userSettingsService.saveFilterSet(78, 'grid', 'New view', []);
  else await userSettingsService.saveTableSetting(78, 'grid', 'New view', {});
  fetch.mockReturnValueOnce(
    new Promise(r => {
      finishFresh = r;
    })
  );
  const fresh = read();
  finishOld({ ok: true, json: async () => ({ success: true, data: [] }) });
  await rejected;
  const value = kind === 'FILTER' ? '[]' : '{"columnOrder":["customer","case"],"columnWidths":{"customer":277}}';
  finishFresh({ ok: true, json: async () => ({ success: true, data: [{ settingName: 'New view', settingValue: value }] }) });
  expect((await fresh)[0].settingName).toBe('New view');
  expect((await read())[0].settingName).toBe('New view');
  expect(fetch).toHaveBeenCalledTimes(3);
});
