import { describe, expect, it, vi } from 'vitest';
import { loadFoldersWithRetry } from '../loadScriptFolders';

describe('loadFoldersWithRetry', () => {
  it('returns the folders of the first successful load', async () => {
    const service = { getAllFolders: vi.fn().mockResolvedValue([{ id: 'f1' }]) };
    await expect(loadFoldersWithRetry(service)).resolves.toEqual([{ id: 'f1' }]);
    expect(service.getAllFolders).toHaveBeenCalledTimes(1);
  });

  it('retries a failed load and gives up after three attempts', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const service = { getAllFolders: vi.fn().mockRejectedValue(new Error('offline')) };
      const result = loadFoldersWithRetry(service);
      const settled = expect(result).rejects.toThrow('offline');
      await vi.runAllTimersAsync();
      await settled;
      expect(service.getAllFolders).toHaveBeenCalledTimes(3);
    } finally {
      warn.mockRestore();
      vi.useRealTimers();
    }
  });
});
