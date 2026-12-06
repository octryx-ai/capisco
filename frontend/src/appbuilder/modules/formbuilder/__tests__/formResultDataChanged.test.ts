/** A successful form submit tells the page that data changed, so widgets with their own queries reload too. */
import { applyWorkflowFormResult } from '../workflowFormResult';

vi.mock('../../../utils/pageParams', () => ({ refreshPageQueries: async () => undefined }));

const args = (result: any) => ({
  result,
  schema: { fields: [], refreshQueries: ['notes'] } as any,
  t: ((k: string, o?: any) => o?.defaultValue ?? k) as any,
  drawerTarget: null,
  setWorkflowResult: () => undefined,
  markSubmitted: () => undefined,
  resetValues: () => undefined,
  clearCommand: () => undefined
});

test('a completed run dispatches data-changed with the named queries', async () => {
  const seen: any[] = [];
  const listen = (e: Event) => seen.push((e as CustomEvent).detail);
  document.addEventListener('appbuilder-data-changed', listen);
  await applyWorkflowFormResult(args({ success: true }));
  document.removeEventListener('appbuilder-data-changed', listen);
  expect(seen).toEqual([{ source: 'formbuilder', queries: ['notes'] }]);
});

test('a failed run does not', async () => {
  const listen = vi.fn();
  document.addEventListener('appbuilder-data-changed', listen);
  await applyWorkflowFormResult(args({ success: false, error: 'no' }));
  document.removeEventListener('appbuilder-data-changed', listen);
  expect(listen).not.toHaveBeenCalled();
});
