import { PANEL_WIDTH, clampPanelWidth, loadPanelWidth, savePanelWidth } from '../panelWidth';
import { breakStorage } from './breakStorage';

afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });

it('defaults to 420 px and keeps every width within 320..640', () => {
  expect(loadPanelWidth()).toBe(PANEL_WIDTH.default);
  expect(PANEL_WIDTH).toEqual({ default: 420, min: 320, max: 640 });
  expect(clampPanelWidth(100)).toBe(320);
  expect(clampPanelWidth(5000)).toBe(640);
  expect(clampPanelWidth(Number.NaN)).toBe(420);
});

it('remembers the dragged width, and never restores an out-of-range or garbage value', () => {
  savePanelWidth(512.4);
  expect(loadPanelWidth()).toBe(512);
  savePanelWidth(9000);
  expect(loadPanelWidth()).toBe(640);
  window.localStorage.setItem('apb.props.panelWidth', 'wide');
  expect(loadPanelWidth()).toBe(420);
});

it('tolerates storage that throws: default width, saving is a no-op', () => {
  breakStorage();
  expect(() => savePanelWidth(500)).not.toThrow();
  expect(loadPanelWidth()).toBe(420);
});

it('the builder store clamps the dragged sidebar width and persists it for the next visit', async () => {
  const { useAppBuilderStore } = await import('../../../store');
  useAppBuilderStore.getState().setRightSidebarWidth(200);
  expect(useAppBuilderStore.getState().rightSidebarWidth).toBe(320);
  useAppBuilderStore.getState().setRightSidebarWidth(555);
  expect(useAppBuilderStore.getState().rightSidebarWidth).toBe(555);
  expect(loadPanelWidth()).toBe(555);
});
