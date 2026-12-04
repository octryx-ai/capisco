import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PageBar } from '../PageBar';
import { pageStatus } from '../pageStatus';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')),
    i18n: { language: 'en' }
  })
}));

const rev = (id: string, timestamp: string, comment = '') => ({ id, name: `Version ${id}`, timestamp, author: 'alice', comment });

describe('the page state in plain words', () => {
  test('draft, published, newer draft, unsaved', () => {
    expect(pageStatus([], false)).toMatchObject({ state: 'new', canPublish: false });
    expect(pageStatus([rev('0.1', '2026-11-05T09:00')], false)).toMatchObject({ state: 'never', draft: '0.1', canPublish: true });
    const published = [rev('1.0', '2026-11-05T10:00', 'Published from draft 0.2'), rev('0.2', '2026-11-05T09:59'), rev('0.1', '2026-11-05T09:00')];
    expect(pageStatus(published, false)).toMatchObject({ state: 'published', published: '1.0', canPublish: false });
    expect(pageStatus(published, true)).toMatchObject({ state: 'published', dirty: true, canPublish: true });
    const newer = [rev('0.3', '2026-11-05T11:00'), ...published];
    expect(pageStatus(newer, false)).toMatchObject({ state: 'draftNewer', draft: '0.3', published: '1.0', canPublish: true });
    // the server lists published versions first, drafts after - the order does not decide
    expect(pageStatus([...published].reverse(), false).state).toBe('published');
    expect(pageStatus(published, false, true)).toMatchObject({ state: 'unknown', canPublish: true });
  });
});

const props = (over: Partial<React.ComponentProps<typeof PageBar>> = {}): React.ComponentProps<typeof PageBar> => ({
  mode: 'preview',
  canEdit: true,
  title: 'Service Monitoring',
  busy: false,
  status: pageStatus([rev('1.0', '2026-11-05T10:00', 'Published from draft 0.2'), rev('0.2', '2026-11-05T09:59')], false),
  onToggleEdit: vi.fn(),
  undo: { can: false, run: vi.fn() },
  redo: { can: false, run: vi.fn() },
  onAddTile: vi.fn(),
  palette: { open: false, toggle: vi.fn() },
  pageSettings: { open: false, toggle: vi.fn() },
  onToggleCode: vi.fn(),
  onCheck: vi.fn(),
  debug: { open: false, errors: 0, toggle: vi.fn() },
  device: { value: 'desktop', set: vi.fn() },
  revisions: [],
  currentRevisionId: null,
  onRestore: vi.fn(),
  onSave: vi.fn(),
  onPublish: vi.fn(),
  ...over
});

afterEach(cleanup);

describe('view first, "Edit" as a switch', () => {
  test('view mode: the page and the switch - no editing tools yet', () => {
    const p = props();
    render(<PageBar {...p} />);
    const toggle = screen.getByRole('switch', { name: /Edit/ });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: /Add tile/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Published - version 1.0');
    fireEvent.click(toggle);
    expect(p.onToggleEdit).toHaveBeenCalled();
  });

  test('edit mode: add tile, more blocks (folded palette), save and publish with the state', () => {
    const p = props({ mode: 'edit', status: pageStatus([rev('0.3', '2026-11-05T11:00'), rev('1.0', '2026-11-05T10:00', 'Published from draft 0.2')], true) });
    render(<PageBar {...p} />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Add tile/ }));
    expect(p.onAddTile).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /More blocks/ }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('status').textContent).toContain('Unsaved changes');
    expect(screen.getByRole('status').getAttribute('title')).toContain('Draft 0.3 saved - readers see version 1.0');
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Publish/ }));
    expect(p.onSave).toHaveBeenCalled();
    expect(p.onPublish).toHaveBeenCalled();
  });

  test('nothing new: Publish is off and says why', () => {
    render(<PageBar {...props({ mode: 'edit' })} />);
    const publish = screen.getByRole('button', { name: /^Publish/ }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    expect(publish.title).toBe('Nothing new to publish');
  });

  test('who may not edit (canEdit false, e.g. a tenant user) sees no switch, no add tile, no save, no versions', () => {
    render(<PageBar {...props({ canEdit: false })} />);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: /Add tile|Save|Publish|Versions/ })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    // even if the mode were edit, the editing buttons stay away
    cleanup();
    render(<PageBar {...props({ canEdit: false, mode: 'edit' })} />);
    expect(screen.queryByRole('button', { name: /Add tile|Save|Publish|Versions|More blocks/ })).toBeNull();
  });
});
