import { useEffect, useState } from 'react';
import MappingListService, { MappingListDto, setAuthContext } from '../../../../../services/MappingListService';
import { useAuth } from '../../../../../../context/AuthContext';

/** The mapping lists a value can be translated with; loaded once the row dialog shows the variables. */
export function useMappingLists(): { lists: MappingListDto[]; loading: boolean } {
  const [lists, setLists] = useState<MappingListDto[]>([]);
  const [loading, setLoading] = useState(false);
  const { getBackendUrl, getApiHeaders } = useAuth();

  useEffect(() => {
    if (typeof getBackendUrl !== 'function' || typeof getApiHeaders !== 'function') return;
    let cancelled = false;
    setLoading(true);
    setAuthContext(getBackendUrl, getApiHeaders);
    MappingListService.getAllMappingLists()
      .then(result => { if (!cancelled) setLists(Array.isArray(result) ? result : []); })
      .catch(error => console.error('Error loading mapping lists:', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [getBackendUrl, getApiHeaders]);

  return { lists, loading };
}
