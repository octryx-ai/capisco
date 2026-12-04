import { it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import WorkflowService from '../WorkflowService';
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
beforeEach(() => {
  vi.mocked(axios.get).mockReset();
  vi.mocked(axios.post).mockReset();
});
it('executes by ID using the USER runtime POST without reading an Admin graph', async () => {
  vi.mocked(axios.get).mockRejectedValue({ response: { status: 403 } });
  vi.mocked(axios.post).mockResolvedValue({ data: { success: true, status: 'completed', response: { accepted: true, runId: 'synthetic-run' } } });
  const service = new WorkflowService(
    () => '/backend',
    () => ({ Authorization: 'Bearer fixture-user-token' })
  );
  const result = await service.executeWorkflowById('17', { idempotencyKey: 'intent' });
  expect(axios.get).not.toHaveBeenCalled();
  expect(axios.post).toHaveBeenCalledWith('/backend/api/workflows/17/execute', { idempotencyKey: 'intent' }, expect.any(Object));
  expect(result.verifiedResponse).toBe(true);
  expect(result.data).toEqual({ accepted: true, runId: 'synthetic-run' });
});
it('never treats reflected input/output as an admitted node receipt', async () => {
  vi.mocked(axios.post).mockResolvedValue({ data: { success: true, output: { accepted: true, runId: 'unverified-payload' } } });
  const result = await new WorkflowService(
    () => '/backend',
    () => ({})
  ).executeWorkflowById('17');
  expect(result.verifiedResponse).toBe(false);
  vi.mocked(axios.post).mockResolvedValue({ data: { success: false, response: { accepted: true, runId: 'unverified-payload' } } });
  expect(
    (
      await new WorkflowService(
        () => '/backend',
        () => ({})
      ).executeWorkflowById('17')
    ).verifiedResponse
  ).toBe(false);
});
