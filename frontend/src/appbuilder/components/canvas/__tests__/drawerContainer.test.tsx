import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Canvas } from '../Canvas';
import { useAppBuilderStore } from '../../../store';
import EventManager from '../../../events/EventManager';
import { CLOSE_DRAWER_EVENT, OPEN_DRAWER_EVENT } from '../../../utils/drawerContext';

// A real page through the real Canvas: one ordinary container and one drawer.
const page = [
  {
    id: 'main',
    type: 'container',
    layout: '1',
    layoutType: 'full-width',
    components: [{ id: 'main-text', type: 'text', content: 'Page body text', properties: {} }]
  },
  {
    id: 'link-drawer',
    type: 'container',
    layout: '1',
    layoutType: 'full-width',
    presentation: 'drawer',
    drawerTitle: 'Machine {{drawer.machine_id}}',
    drawerWidth: '600',
    components: [{ id: 'drawer-text', type: 'text', content: 'Compare {{drawer.machine_id}} with {{selection.machine_id}}', properties: {} }]
  }
];

const show = (mode: 'view' | 'edit') => {
  act(() => {
    useAppBuilderStore.setState({ containers: JSON.parse(JSON.stringify(page)), mode, settings: {} } as any);
  });
  return render(
    <MemoryRouter>
      <button type="button">Opener</button>
      <Canvas />
    </MemoryRouter>
  );
};
const fire = (name: string, detail: any) =>
  act(() => {
    document.dispatchEvent(new CustomEvent(name, { detail }));
  });

beforeEach(() => {
  (window as any).capiscoSelectedRow = { machine_id: 'M-1' };
});
afterEach(() => {
  cleanup();
  delete (window as any).capiscoSelectedRow;
  act(() => {
    useAppBuilderStore.setState({ containers: [], mode: 'edit' } as any);
  });
});

describe('container presentation drawer (viewer)', () => {
  it('is not in the page flow until opened, then an accessible side panel with the opening data', () => {
    show('view');
    expect(screen.getByText('Page body text')).toBeTruthy();
    expect(screen.queryByText(/^Compare/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    // Another drawer id does nothing.
    fire(OPEN_DRAWER_EVENT, { target: 'other', data: { machine_id: 'X' } });
    expect(screen.queryByRole('dialog')).toBeNull();

    screen.getByRole('button', { name: 'Opener' }).focus();
    fire(OPEN_DRAWER_EVENT, { target: 'link-drawer', data: { machine_id: 'M-7' } });
    const dialog = screen.getByRole('dialog', { name: 'Machine M-7' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.style.width).toBe('min(600px, 92vw)');
    expect(dialog.textContent).toContain('Compare M-7 with M-1');
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Opener' }));
  });

  it('closes on the backdrop, the close button and the close event (own id or none), not on another id', () => {
    show('view');
    const open = () => fire(OPEN_DRAWER_EVENT, { target: 'link-drawer', data: { machine_id: 'M-7' } });

    open();
    fireEvent.click(screen.getByTestId('drawer-backdrop-link-drawer'));
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fire(CLOSE_DRAWER_EVENT, { target: 'some-other-drawer' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fire(CLOSE_DRAWER_EVENT, { target: 'link-drawer' });
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fire(CLOSE_DRAWER_EVENT, {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens and closes through the event manager actions showDrawer / closeDrawer', async () => {
    show('view');
    const run = (actionType: any, config: any) =>
      act(async () => {
        const result = await EventManager.executeAction({ id: 'h', eventName: 'onClick', actionType, config } as any, {} as any);
        expect(result.success).toBe(true);
      });
    await run('showDrawer', { drawerId: 'link-drawer', data: { machine_id: '{{selection.machine_id}}' } });
    expect(screen.getByRole('dialog', { name: 'Machine M-1' })).toBeTruthy();
    await run('closeDrawer', { drawerId: 'link-drawer' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('container presentation drawer (editor)', () => {
  it('stays inline in the canvas with a Drawer badge so it can be edited', () => {
    show('edit');
    expect(screen.queryByRole('dialog')).toBeNull();
    const frame = document.querySelector('[data-drawer-edit="link-drawer"]') as HTMLElement;
    expect(frame).toBeTruthy();
    expect(frame.textContent).toContain('Drawer');
    expect(frame.textContent).toContain('{{drawer.machine_id}}');
  });
});
