import React from 'react';
import { render, act, fireEvent } from '@testing-library/react';
const state = vi.hoisted(() => ({ t: (k: string, o: any) => o?.defaultValue || k }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => ({ render: ({ component }: any) => <div>{component.id}</div> }) }));
vi.mock('../BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));
import { ColumnsContainer } from '../ColumnsContainer';
import { StickyStackProvider } from '../sticky/StickyStack';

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
  { id: 'facts', type: 'text', column: 0, columnSpan: 12, properties: { sectionTab: 'overview' } },
  { id: 'past', type: 'text', column: 0, columnSpan: 12, properties: { sectionTab: 'history' } },
  { id: 'memo', type: 'text', column: 0, columnSpan: 12, properties: { sectionTab: 'notes' } }
];
const container = (extra: any = {}) => ({
  id: 'case',
  type: 'container',
  layout: '',
  columnCount: 12,
  minColumnWidth: 65,
  sectionTabs: tabs,
  sectionMode: 'sections',
  sectionLazy: false,
  components,
  ...extra
});

/** Document geometry: each section has a fixed top in the scrolling content; its viewport top follows scrollTop. */
const geometry = (scroller: HTMLElement, scrollerTop: number, tops: Record<string, number>, height = 600) => {
  let scrollTop = 0;
  Object.defineProperty(scroller, 'scrollTop', {
    configurable: true,
    get: () => scrollTop,
    set: v => {
      scrollTop = v;
    }
  });
  Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 5000 });
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => height });
  scroller.getBoundingClientRect = () => ({ top: scrollerTop, bottom: scrollerTop + height, left: 0, right: 1000, width: 1000, height }) as DOMRect;
  (scroller as any).scrollTo = vi.fn(({ top }: { top: number }) => {
    scrollTop = top;
  });
  scroller.querySelectorAll<HTMLElement>('section[data-section]').forEach(el => {
    const id = el.dataset.section!;
    el.getBoundingClientRect = () => {
      const top = scrollerTop + tops[id] - scrollTop;
      return { top, bottom: top + 700, left: 0, right: 1000, width: 1000, height: 700 } as DOMRect;
    };
  });
  return {
    setTop: (v: number) => {
      scrollTop = v;
    },
    scrollTo: (scroller as any).scrollTo as ReturnType<typeof vi.fn>
  };
};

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
  // Runs the frame at once; 0 = "no frame pending" for the throttles that keep the id.
  vi.stubGlobal('requestAnimationFrame', (cb: any) => {
    cb(0);
    return 0;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

test("sectionScroll 'area': the tab bar sits above an own scroll box with a measured height; nothing registers as sticky", () => {
  const r = render(
    <StickyStackProvider>
      <ColumnsContainer {...props} container={container({ sectionScroll: 'area' })} />
    </StickyStackProvider>
  );
  const area = r.container.querySelector('[data-section-area="case"]') as HTMLElement;
  expect(area).not.toBeNull();
  expect(area.style.height).toMatch(/px$/);
  const bar = r.container.querySelector('nav.apb-section-tabs') as HTMLElement;
  expect(bar.style.position).toBe('');
  // the bar is outside the scrolling box, the sections inside it
  expect(area.contains(bar)).toBe(false);
  expect(area.querySelectorAll('section[data-section]')).toHaveLength(3);
});

test('area: the scroll-spy reads the sections against the area, and a tab click scrolls the area (not the page)', () => {
  const r = render(
    <StickyStackProvider>
      <ColumnsContainer {...props} container={container({ sectionScroll: 'area' })} />
    </StickyStackProvider>
  );
  const area = r.container.querySelector('[data-section-area="case"]') as HTMLElement;
  const g = geometry(area, 400, { overview: 0, history: 800, notes: 1600 });
  act(() => {
    g.setTop(900);
    fireEvent.scroll(area);
  });
  expect(r.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBe('location');
  act(() => {
    fireEvent.click(r.getByRole('link', { name: 'Notes' }));
  });
  expect(g.scrollTo).toHaveBeenLastCalledWith({ top: 1600, behavior: 'smooth' });
});

test('in the editor an area container scrolls with the page as before', () => {
  const r = render(<ColumnsContainer {...props} editMode container={container({ sectionScroll: 'area' })} />);
  expect(r.container.querySelector('[data-section-area]')).toBeNull();
});

test('deep link on arrival: the target is followed while the content above it is still growing, until the user scrolls', () => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/#notes');
  const tops = { overview: 0, history: 300, notes: 600 };
  // The page scroller exists before the container mounts its sections; geometry is attached right after render.
  const host = document.createElement('div');
  host.style.overflowY = 'auto';
  document.body.appendChild(host);
  let g: ReturnType<typeof geometry> | null = null;
  const proto = HTMLElement.prototype as any;
  const original = proto.scrollTo;
  proto.scrollTo = function (this: HTMLElement, arg: any) {
    if (this === host && g) g.scrollTo(arg);
  };
  try {
    const r = render(
      <StickyStackProvider>
        <ColumnsContainer {...props} container={container()} />
      </StickyStackProvider>,
      { container: host }
    );
    g = geometry(host, 0, tops, 800);
    // the arrival jump ran during mount (before the geometry existed): the following catches up
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(host.scrollTop).toBe(600);
    // a query above arrives two seconds later and pushes the section down
    tops.notes = 1400;
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(host.scrollTop).toBe(1400);
    expect(r.getByRole('link', { name: 'Notes' }).getAttribute('aria-current')).toBe('location');
    // the user takes over: no more following
    act(() => {
      fireEvent.wheel(window);
    });
    tops.notes = 2000;
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(host.scrollTop).toBe(1400);
  } finally {
    proto.scrollTo = original;
    document.body.removeChild(host);
  }
});
