import React, { useEffect } from 'react';
import { cleanup, render } from '@testing-library/react';
import { useRoutePageParams } from '../useRoutePageParams';
import { useAppBuilderStore } from '../../store';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('installs parameters before startup effects and widget effects, including encoded text and leading zeros', () => {
  const reads: unknown[] = [];
  function Widget() { useEffect(() => { reads.push({ ...window.appBuilderPageParams }); }, []); return null; }
  function Page({ id, search }: { id?: string; search: string }) {
    const ready = useRoutePageParams(id, search);
    useEffect(() => { reads.push({ ...window.appBuilderPageParams }); }, [id]);
    return ready ? <Widget key={`${id}:${search}`} /> : null;
  }
  const invalidate = vi.spyOn(useAppBuilderStore.getState(), 'invalidateByTrigger');
  const page = render(<Page id="95" search="?event_id=00123&label=A%26B" />);
  expect(reads).toEqual([{ event_id: '00123', label: 'A&B' }, { event_id: '00123', label: 'A&B' }]);
  expect(invalidate).not.toHaveBeenCalled();
  page.rerender(<Page id="95" search="?event_id=00456" />);
  expect(reads.at(-1)).toEqual({ event_id: '00456' });
  expect(invalidate).toHaveBeenCalledExactlyOnceWith('params');
  page.rerender(<Page id="97" search="?card_bin=005583" />);
  expect(reads.slice(-2)).toEqual([{ card_bin: '005583' }, { card_bin: '005583' }]);
  expect(invalidate).toHaveBeenCalledTimes(1);
  page.unmount(); expect(window.appBuilderPageParams).toEqual({});
});
it('supports a new unsaved page without an id and leaves a newer context owner intact', () => {
  function Page() { useRoutePageParams(undefined, ''); return null; }
  const page = render(<Page />); expect(window.appBuilderPageParams).toEqual({});
  window.appBuilderPageParams = { event_id: 'new-owner' };
  page.unmount(); expect(window.appBuilderPageParams).toEqual({ event_id: 'new-owner' });
});
