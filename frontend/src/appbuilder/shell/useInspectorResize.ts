import { useCallback, useEffect } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';

/** Dragging the handle sets the inspector width from the window's right edge; the store clamps and remembers it. */
export const useInspectorResize = () => {
  const { isResizing, setIsResizing, setRightSidebarWidth } = useAppBuilderStore(
    (state) => ({
      isResizing: state.isResizingRightSidebar,
      setIsResizing: state.setIsResizingRightSidebar,
      setRightSidebarWidth: state.setRightSidebarWidth,
    }),
    shallow
  );
  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!isResizing) return;
    setRightSidebarWidth(window.innerWidth - e.clientX);
  }, [isResizing, setRightSidebarWidth]);
  const handleResizeEnd = useCallback(() => {
    setIsResizing(false);
  }, [setIsResizing]);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleResizeMove);
      window.addEventListener('mouseup', handleResizeEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleResizeMove);
      window.removeEventListener('mouseup', handleResizeEnd);
    };
  }, [isResizing, handleResizeMove, handleResizeEnd]);

  return isResizing;
};
