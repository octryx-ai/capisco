import {act, cleanup, fireEvent, renderHook} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import {useViewportGridHeight} from '../hooks/useViewportGridHeight';

afterEach(()=>{cleanup();document.body.innerHTML='';vi.unstubAllGlobals();vi.restoreAllMocks();});

test('fits the actual scroll work area, responds to layout/resize and disconnects on unmount',()=>{
  const frame=document.createElement('div');frame.style.overflowY='auto';
  Object.defineProperties(frame,{clientHeight:{value:500},scrollHeight:{value:1000}});
  vi.stubGlobal('innerHeight',1000);
  const grid=document.createElement('div');frame.append(grid);document.body.append(frame);
  let top=300,bottom=800;
  vi.spyOn(frame,'getBoundingClientRect').mockImplementation(()=>({bottom}) as DOMRect);
  vi.spyOn(grid,'getBoundingClientRect').mockImplementation(()=>({top}) as DOMRect);
  const disconnect=vi.fn(),observe=vi.fn();
  vi.stubGlobal('ResizeObserver',class{observe=observe;disconnect=disconnect;});
  let queued:FrameRequestCallback|undefined;
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{queued=callback;return 4;});
  const cancel=vi.fn();vi.stubGlobal('cancelAnimationFrame',cancel);
  const ref={current:grid};
  const hook=renderHook(({key})=>useViewportGridHeight(ref,true,760,key),{initialProps:{key:'initial'}});
  expect(hook.result.current).toBe(484);
  top=400;hook.rerender({key:'more-filter-chips'});expect(hook.result.current).toBe(384);
  bottom=700;fireEvent(window,new Event('resize'));act(()=>queued?.(0));expect(hook.result.current).toBe(284);
  fireEvent(window,new Event('resize'));hook.unmount();expect(disconnect).toHaveBeenCalled();expect(cancel).toHaveBeenCalledWith(4);
});
test('legacy height modes do not observe or resize the grid',()=>{
  const observe=vi.fn();vi.stubGlobal('ResizeObserver',class{constructor(){observe();}});
  const hook=renderHook(()=>useViewportGridHeight({current:null},false,560,'legacy'));
  expect(hook.result.current).toBe(560);expect(observe).not.toHaveBeenCalled();
});
