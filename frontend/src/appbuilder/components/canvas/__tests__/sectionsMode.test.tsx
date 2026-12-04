import React from 'react';
import { render, act, fireEvent } from '@testing-library/react';
const state = vi.hoisted(() => ({ t: (k: string, o: any) => o?.defaultValue || k }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => ({ render: ({ component }: any) => <div>{component.id}</div> }) }));
vi.mock('../BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));
import { ColumnsContainer } from '../ColumnsContainer';
import { StickyStackProvider } from '../sticky/StickyStack';
import { LAYOUT_DRAG_TYPE } from '../layoutEditing';

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const props: any = {
  onContainerClick: () => {},
  onComponentSelect: () => {},
  onComponentSettingsClick: () => {},
  selectedComponentIds: [],
  selectedComponentId: null,
  editMode: false
};
const tabs = JSON.stringify([
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
  { id: 'notes', label: 'Notes' }
]);
const components = [
  { id: 'facts', type: 'text', column: 0, columnSpan: 8, properties: { sectionTab: 'overview' } },
  { id: 'past', type: 'text', column: 0, columnSpan: 8, properties: { sectionTab: 'history' } },
  { id: 'memo', type: 'text', column: 0, columnSpan: 8, properties: { sectionTab: 'notes' } },
  { id: 'shared', type: 'text', column: 8, columnSpan: 4 }
];
const container = (extra: any = {}) => ({
  id: 'case',
  type: 'container',
  layout: '',
  columnCount: 12,
  minColumnWidth: 65,
  columnFlow: 'regions',
  contextColumn: 8,
  sectionTabs: tabs,
  components,
  ...extra
});

test('without sectionMode the tabs behave exactly as before: one tab, role=tab buttons, no sticky bar', () => {
  const r = render(<ColumnsContainer {...props} container={container()} />);
  expect(r.queryByText('facts')).not.toBeNull();
  expect(r.queryByText('past')).toBeNull();
  expect(r.getAllByRole('tab')).toHaveLength(3);
  expect((r.container.querySelector('.apb-section-tabs') as HTMLElement).style.position).toBe('');
});

test('sections mode stacks every tab as a section, shared widgets first, with a sticky link bar', () => {
  const r = render(
    <StickyStackProvider>
      <ColumnsContainer {...props} container={container({ sectionMode: 'sections', sectionLazy: false })} />
    </StickyStackProvider>
  );
  const sections = [...r.container.querySelectorAll('section[data-section]')].map(el => el.getAttribute('data-section'));
  expect(sections).toEqual(['overview', 'history', 'notes']);
  for (const id of ['facts', 'past', 'memo', 'shared']) expect(r.queryByText(id)).not.toBeNull();
  // the shared widget is in the block before the first section
  expect(
    r.getByText('shared').compareDocumentPosition(r.container.querySelector('section[data-section="overview"]')!) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  const bar = r.container.querySelector('nav.apb-section-tabs') as HTMLElement;
  expect(bar.style.position).toBe('sticky');
  expect(r.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe('location');
  expect(r.queryAllByRole('tab')).toHaveLength(0);
});

test('a tab click marks it current, writes the deep link and scrolls the section below the sticky bar', () => {
  const scrollTo = vi.fn();
  (HTMLElement.prototype as any).scrollTo = scrollTo;
  vi.stubGlobal('requestAnimationFrame', (cb: any) => {
    cb(0);
    return 1;
  });
  const r = render(
    <StickyStackProvider>
      <div style={{ overflowY: 'auto' }}>
        <ColumnsContainer {...props} container={container({ sectionMode: 'sections', sectionLazy: false })} />
      </div>
    </StickyStackProvider>
  );
  act(() => {
    fireEvent.click(r.getByRole('link', { name: 'Notes' }));
  });
  expect(r.getByRole('link', { name: 'Notes' }).getAttribute('aria-current')).toBe('location');
  expect(r.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBeNull();
  expect(window.location.hash).toBe('#notes');
  expect(scrollTo).toHaveBeenCalled();
});

test('lazy sections hold a placeholder until they come near; a deep link mounts everything up to its target', () => {
  window.history.replaceState(null, '', '/#history');
  const r = render(
    <StickyStackProvider>
      <ColumnsContainer {...props} container={container({ sectionMode: 'sections' })} />
    </StickyStackProvider>
  );
  expect(r.queryByText('facts')).not.toBeNull();
  expect(r.queryByText('past')).not.toBeNull();
  expect(r.queryByText('memo')).toBeNull();
  expect(r.container.querySelectorAll('.apb-section-placeholder')).toHaveLength(1);
});

test('editor: a new widget dropped into a section belongs to that section', () => {
  const drop = vi.fn();
  const r = render(
    <ColumnsContainer
      {...props}
      editMode
      onExternalDrop={drop}
      container={container({ sectionMode: 'sections', components: components.filter(c => c.id !== 'memo') })}
    />
  );
  const zone = r.container.querySelector('section[data-section="notes"] .apb-section-drop')!;
  const event = new Event('drop', { bubbles: true });
  Object.defineProperty(event, 'dataTransfer', { value: { getData: (key: string) => (key === 'isNew' ? 'true' : '') } });
  act(() => {
    zone.dispatchEvent(event);
  });
  expect(drop).toHaveBeenCalledWith(expect.anything(), 'case', 'notes');
});

test('editor: moving a widget into another section re-assigns its tab', () => {
  const update = vi.fn();
  const r = render(<ColumnsContainer {...props} editMode onUpdateContainer={update} container={container({ sectionMode: 'sections' })} />);
  const target = r.container.querySelector('section[data-section="notes"] [data-column-region]')!;
  const event = new Event('drop', { bubbles: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { getData: (key: string) => (key === LAYOUT_DRAG_TYPE ? JSON.stringify({ containerId: 'case', componentId: 'facts' }) : '') }
  });
  act(() => {
    target.dispatchEvent(event);
  });
  expect(update).toHaveBeenCalledTimes(1);
  const moved = update.mock.calls[0][1].components.find((c: any) => c.id === 'facts');
  expect(moved.properties.sectionTab).toBe('notes');
  expect(moved.column).toBe(0);
});

test('a tab for ADMIN only: other users get neither the tab nor its widgets, an admin gets both, the editor shows it', () => {
  const restricted = JSON.stringify([
    { id: 'overview', label: 'Overview' },
    { id: 'history', label: 'History', visibleRoles: 'ADMIN' }
  ]);
  const store = vi.fn(() => JSON.stringify({ roles: ['USER'] }));
  vi.stubGlobal('localStorage', { getItem: store, setItem: () => undefined, removeItem: () => undefined });
  const user = render(<ColumnsContainer {...props} container={container({ sectionTabs: restricted, sectionMode: 'sections', sectionLazy: false })} />);
  expect(user.queryByText('History')).toBeNull();
  expect(user.queryByText('past')).toBeNull();
  // a widget of the hidden tab does not fall back to "shown on every tab"
  expect(user.queryByText('facts')).not.toBeNull();
  user.unmount();
  store.mockImplementation(() => JSON.stringify({ roles: ['ADMIN'] }));
  const admin = render(<ColumnsContainer {...props} container={container({ sectionTabs: restricted, sectionMode: 'sections', sectionLazy: false })} />);
  expect(admin.queryByText('past')).not.toBeNull();
  admin.unmount();
  store.mockImplementation(() => JSON.stringify({ roles: ['USER'] }));
  const editor = render(<ColumnsContainer {...props} editMode container={container({ sectionTabs: restricted })} />);
  expect(editor.getAllByRole('tab')).toHaveLength(2);
});
