import React, { useMemo, useRef } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FlowHeightProvider, useFlowGridHeight } from '../flowSizing';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('measures remaining content space for the real table hook, grows with the boundary, and cleans up observers', () => {
  let bottom = 700,
    top = 200,
    notify: (() => void) | undefined;
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe() {}
      disconnect = disconnect;
    }
  );
  const frames: Array<FrameRequestCallback> = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.boundary ? ({ bottom } as DOMRect) : ({ top } as DOMRect);
  });
  function Grid() {
    const ref = useRef<HTMLDivElement>(null);
    const height = useFlowGridHeight(ref, 'filters');
    return (
      <div ref={ref} data-testid="height">
        {height ?? 'natural'}
      </div>
    );
  }
  function Fixture({ fixed }: { fixed: boolean }) {
    const ref = useRef<HTMLDivElement>(null),
      context = useMemo(() => ({ ref, fixed }), [fixed]);
    return (
      <div ref={ref} data-boundary="yes" style={{ paddingBottom: 8 }}>
        <FlowHeightProvider value={context}>
          <Grid />
        </FlowHeightProvider>
      </div>
    );
  }
  const view = render(<Fixture fixed />);
  expect(screen.getByTestId('height')).toHaveTextContent('492');
  act(() => {
    bottom += 120;
    notify!();
    notify!();
  });
  expect(frames).toHaveLength(1);
  act(() => {
    frames.shift()!(0);
  });
  expect(screen.getByTestId('height')).toHaveTextContent('612');
  act(() => {
    top += 60;
    notify!();
    frames.shift()!(0);
  });
  expect(screen.getByTestId('height')).toHaveTextContent('552');
  view.rerender(<Fixture fixed={false} />);
  expect(screen.getByTestId('height')).toHaveTextContent('natural');
  expect(disconnect).toHaveBeenCalledOnce();
  view.unmount();
});
