import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { requestedEditorTarget } from './editorLinks';

/** Opens the item an editor was asked for (?open=12 or ?open=new) once, as soon as its list has loaded. */
export const useRequestedEditorTarget = (ready: boolean, open: (target: number | 'new') => void): void => {
  const location = useLocation();
  const pending = useRef(requestedEditorTarget(location.search));
  useEffect(() => {
    if (!ready || pending.current === null) return;
    const target = pending.current;
    pending.current = null;
    open(target);
    // Only the moment the list is ready counts; later renders must not reopen the item.
  }, [ready]);
};

export default useRequestedEditorTarget;
