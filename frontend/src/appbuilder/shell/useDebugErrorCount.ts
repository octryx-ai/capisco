import { useEffect, useState } from 'react';

/** Number of error entries in the debug log, refreshed whenever the log changes. */
export const useDebugErrorCount = () => {
  const [debugErrorCount, setDebugErrorCount] = useState(0);
  useEffect(() => {
    const refresh = async () => {
      const { getDebugEntries } = await import('../utils/debugLog');
      setDebugErrorCount(getDebugEntries().filter(e => e.severity === 'error').length);
    };
    document.addEventListener('appbuilder-debug-log', refresh);
    return () => document.removeEventListener('appbuilder-debug-log', refresh);
  }, []);
  return debugErrorCount;
};
