import { useCallback, useMemo } from 'react';
import { usePageQuery } from '../../hooks/usePageData';
import { getCurrentUserRoles } from '../../utils/userVisibility';
import { fieldMapOf, hidesInternal, mapEntries, parseKindMap, visibleEntries, type ConversationEntry } from './conversationModel';
import { conversationSampleRows } from './conversationSampleRows';

export interface ConversationData {
  entries: ConversationEntry[];
  loading: boolean;
  error: string | null;
  truncated: boolean;
  sample: boolean;
  hideInternal: boolean;
  reload: () => Promise<unknown>;
}

/**
 * The entries of the widget's page query, mapped and filtered for the signed-in user. The editor shows sample entries
 * while the query has no rows; the viewer never does.
 */
export function useConversationEntries(props: Record<string, any>, editMode: boolean): ConversationData {
  const query = usePageQuery(props.queryName || '');
  const sample = editMode && (!query.exists || query.data.length === 0);
  const rows = sample ? conversationSampleRows : query.data;
  const hideInternal = hidesInternal(props.hideInternalForRoles, getCurrentUserRoles());
  const fieldsKey = JSON.stringify(fieldMapOf(props));
  const entries = useMemo(
    () => visibleEntries(mapEntries(rows, JSON.parse(fieldsKey), parseKindMap(props.kindMap)), hideInternal),
    [rows, fieldsKey, props.kindMap, hideInternal]
  );
  const { run } = query;
  const reload = useCallback(() => run({ force: true }), [run]);
  return {
    entries,
    loading: !sample && query.loading,
    error: sample ? null : query.error,
    truncated: !sample && query.truncated,
    sample,
    hideInternal,
    reload
  };
}
