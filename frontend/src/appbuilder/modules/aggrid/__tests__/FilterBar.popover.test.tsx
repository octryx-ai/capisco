import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FilterBar } from '../components/FilterBar';
import { fitPopover } from '../../../components/common/ViewportPopover';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k }) }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [] }));
let rect: any;
beforeEach(() => {
  rect = { left: 360, right: 386, top: 100, bottom: 124, width: 26, height: 24 };
  vi.stubGlobal('innerWidth', 900);
  vi.stubGlobal('innerHeight', 600);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    return this.dataset.testid === 'filter-add-toggle' ? rect : ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 } as DOMRect);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const fixture = (onOpen = vi.fn()) =>
  render(
    <div
      data-testid="clip"
      style={{ overflow: 'hidden', width: 148, '--apb-surface': '#123456', '--apb-text': '#eeeeee', '--apb-border': '#789abc' } as React.CSSProperties}
    >
      <div style={{ overflow: 'auto' }}>
        <FilterBar
          activeFilters={[]}
          standardFilters={[]}
          enforceRequired={false}
          columns={['id', 'customer', 'amount']}
          columnConfigs={{ customer: { title: 'Customer alias' } }}
          onRemoveFilter={() => {}}
          onEditFilter={() => {}}
          onClearAll={() => {}}
          onOpenColumnFilter={onOpen}
        />
      </div>
    </div>
  );
it('escapes both clipping ancestors, copies local theme variables, autofocuses search and keeps one list scroll surface', () => {
  fixture();
  const toggle = screen.getByTestId('filter-add-toggle');
  fireEvent.click(toggle);
  const panel = screen.getByTestId('aggrid-add-filter-menu');
  expect(screen.getByTestId('clip')).not.toContainElement(panel);
  expect(panel.parentElement).toBe(document.body);
  expect(panel).toHaveStyle({ position: 'fixed', overflow: 'hidden' });
  expect(panel.style.left).toBe('360px');
  expect(panel.style.getPropertyValue('--apb-surface')).toBe('#123456');
  expect(panel.style.getPropertyValue('--apb-text')).toBe('#eeeeee');
  expect(screen.getByTestId('filter-column-picker-search')).toHaveFocus();
  expect(screen.getByTestId('filter-column-picker-list')).toHaveStyle({ overflowY: 'auto', minHeight: '0' });
  expect(screen.getByTestId('filter-column-picker-header')).toHaveStyle({ flexShrink: '0' });
  expect(toggle).toHaveAttribute('aria-label', 'Add system filter');
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
});
it('searches aliases, selects the same field callback and closes; outside and Escape close without selecting', () => {
  const open = vi.fn();
  fixture(open);
  const toggle = screen.getByTestId('filter-add-toggle');
  fireEvent.click(toggle);
  fireEvent.change(screen.getByTestId('filter-column-picker-search'), { target: { value: 'alias' } });
  expect(screen.queryByRole('button', { name: 'amount', exact: true })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Customer alias', exact: true }));
  expect(open).toHaveBeenCalledExactlyOnceWith('customer');
  expect(screen.queryByTestId('aggrid-add-filter-menu')).toBeNull();
  fireEvent.click(toggle);
  fireEvent.keyDown(screen.getByTestId('filter-column-picker-search'), { key: 'Escape' });
  expect(screen.queryByTestId('aggrid-add-filter-menu')).toBeNull();
  expect(toggle).toHaveFocus();
  fireEvent.click(toggle);
  fireEvent.mouseDown(document.body);
  expect(screen.queryByTestId('aggrid-add-filter-menu')).toBeNull();
  expect(open).toHaveBeenCalledTimes(1);
});
it('clamps at the viewport edge, repositions on ancestor scroll and resize, and updates inherited theme', async () => {
  rect = { left: 880, right: 900, top: 550, bottom: 574, width: 20, height: 24 };
  fixture();
  fireEvent.click(screen.getByTestId('filter-add-toggle'));
  const panel = screen.getByTestId('aggrid-add-filter-menu');
  expect(Number.parseFloat(panel.style.left) + Number.parseFloat(panel.style.width)).toBeLessThanOrEqual(892);
  expect(panel.style.top).toBe('');
  expect(panel.style.bottom).toBe('56px');
  fireEvent.change(screen.getByTestId('filter-column-picker-search'), { target: { value: 'alias' } });
  expect(panel.style.bottom).toBe('56px');
  rect = { left: 200, right: 226, top: 80, bottom: 104, width: 26, height: 24 };
  fireEvent.scroll(screen.getByTestId('clip'));
  await waitFor(() => expect(panel.style.top).toBe('110px'));
  vi.stubGlobal('innerWidth', 280);
  fireEvent(window, new Event('resize'));
  await waitFor(() => expect(panel.style.width).toBe('264px'));
  expect(Number.parseFloat(panel.style.left) + Number.parseFloat(panel.style.width)).toBeLessThanOrEqual(272);
  act(() => {
    screen.getByTestId('clip').style.setProperty('--apb-surface', '#654321');
  });
  await waitFor(() => expect(panel.style.getPropertyValue('--apb-surface')).toBe('#654321'));
  fireEvent.mouseDown(screen.getByTestId('filter-column-picker-search'));
  expect(panel).toBeVisible();
});
it('uses the visual viewport bounds including offsets for a keyboard/zoom viewport', () => {
  const fitted = fitPopover({ left: 390, right: 410, top: 300, bottom: 324 }, { left: 40, top: 200, width: 300, height: 200 });
  expect(fitted.left).toBeGreaterThanOrEqual(48);
  expect(fitted.left + fitted.width).toBeLessThanOrEqual(332);
  expect(fitted.top).toBeGreaterThanOrEqual(208);
  expect(fitted.top + fitted.maxHeight).toBeLessThanOrEqual(392);
});

it('opens at the trigger left, only falling back leftward when the right viewport edge requires it', () => {
  expect(fitPopover({ left: 350, right: 376, top: 100, bottom: 124 }, { left: 0, top: 0, width: 1200, height: 900 }).left).toBe(350);
  const edge = fitPopover({ left: 1170, right: 1196, top: 100, bottom: 124 }, { left: 0, top: 0, width: 1200, height: 900 });
  expect(edge.left).toBe(872);
  expect(edge.left + edge.width).toBe(1192);
  const scrolled = fitPopover({ left: 350, right: 376, top: 1000, bottom: 1024 }, { left: 0, top: 0, width: 600, height: 400 });
  expect(scrolled.top + scrolled.maxHeight).toBeLessThanOrEqual(392);
});
it('focuses only after the positioned panel is visible, never again on resize or list changes', async () => {
  const visible: boolean[] = [];
  const original = HTMLInputElement.prototype.focus;
  vi.spyOn(HTMLInputElement.prototype, 'focus').mockImplementation(function () {
    visible.push(this.closest<HTMLElement>('[role="dialog"]')?.style.visibility !== 'hidden');
    original.call(this);
  });
  fixture();
  fireEvent.click(screen.getByTestId('filter-add-toggle'));
  expect(visible).toEqual([true]);
  fireEvent.change(screen.getByTestId('filter-column-picker-search'), { target: { value: 'alias' } });
  fireEvent(window, new Event('resize'));
  await waitFor(() => expect(screen.getByTestId('aggrid-add-filter-menu')).toBeVisible());
  expect(visible).toEqual([true]);
});
