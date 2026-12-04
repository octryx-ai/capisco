/**
 * Page windows: a link with openIn "window" opens the page over the current one (a case stays open), and inside the
 * window links stay in it.
 */
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && o.defaultValue) || k }) }));
vi.mock('../../AppBuilderViewer', () => ({ default: () => null }));
vi.mock('../../../components/Layout/instanceDesign', () => ({ useInstanceDesign: () => ({}), instanceDesignStyle: () => ({}) }));

import { PageWindowHost } from '../PageWindow';
import { followInWindow, opensWindow } from '../../utils/pageWindow';
import { internalPageLink } from '../../utils/pageLink';

test('a window link opens the page in a window, Esc closes it and the page underneath reloads', () => {
  const { container } = render(<MemoryRouter><PageWindowHost /></MemoryRouter>);
  expect(container.querySelector('iframe')).toBeNull();
  const link = { pageId: 155, params: { order_id: 'order' }, openIn: 'window' };
  const href = internalPageLink(link, { order: 'T1' })!;
  const prevent = vi.fn();
  act(() => { expect(followInWindow(link, href, 'Order T1', { preventDefault: prevent, stopPropagation: vi.fn() })).toBe(true); });
  expect(prevent).toHaveBeenCalled();
  expect(container.querySelector('iframe')!.getAttribute('src')).toBe('/appbuilder/155/window?order_id=T1');
  expect(container.textContent).toContain('Order T1');
  const reloaded = vi.fn();
  document.addEventListener('appbuilder-data-changed', reloaded);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(container.querySelector('iframe')).toBeNull();
  expect(reloaded).toHaveBeenCalled();
});

test('a normal link keeps navigating; inside a window links stay in it', () => {
  expect(opensWindow({ pageId: 1 })).toBe(false);
  expect(followInWindow({ pageId: 1 }, '/appbuilder/1/view', undefined)).toBe(false);
  window.history.pushState({}, '', '/appbuilder/155/window?order_id=T1');
  try {
    expect(opensWindow({ pageId: 2, openIn: 'window' })).toBe(false);
    expect(internalPageLink({ pageId: 2, params: { order: 'order' } }, { order: 'O1' })).toBe('/appbuilder/2/window?order=O1');
  } finally {
    window.history.pushState({}, '', '/');
  }
});
