import { useEffect, useState } from 'react';
import { getAuthHeaders, getBackendUrl } from '../../../utils/backend';
import { cachedGet } from '../../../../utils/apiCache';
import { storedActiveWorkspace } from '../../../../hooks/activeWorkspaceKey';
import type { ObjectLinkTarget } from '../../../../components/Objects/objectTypes';

const NONE: Record<string, ObjectLinkTarget> = {};

/** The columns of the grid's dataset that hold object keys, asked for only when the grid opted into object links. */
export const useObjectLinkTargets = (enabled: boolean, datasetId: string | number | null | undefined): Record<string, ObjectLinkTarget> => {
  const [links, setLinks] = useState<Record<string, ObjectLinkTarget>>(NONE);
  useEffect(() => {
    if (!enabled || !datasetId) {
      setLinks(NONE);
      return undefined;
    }
    let cancelled = false;
    const workspace = storedActiveWorkspace();
    const query = `datasetId=${encodeURIComponent(String(datasetId))}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ''}`;
    cachedGet(`${getBackendUrl()}/api/ontology/runtime/links?${query}`, getAuthHeaders(false))
      .then((data: Record<string, ObjectLinkTarget>) => !cancelled && setLinks(data && typeof data === 'object' ? data : NONE))
      .catch(() => !cancelled && setLinks(NONE));
    return () => {
      cancelled = true;
    };
  }, [enabled, datasetId]);
  return links;
};
