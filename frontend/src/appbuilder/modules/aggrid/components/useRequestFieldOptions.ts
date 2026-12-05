import { useCallback, useEffect, useState } from 'react';
import MappingListService from '../../../services/MappingListService';
import { useAppBuilderStore } from '../../../store';
import { queryOptions } from '../../../pagefilters/model';
import type { RequestField, RequestOption } from './requestDialogFields';

/**
 * Options of the select fields of an open request dialog: fixed options, a mapping list, or the rows of a page query.
 * A query is run again whenever the dialog opens, so a list such as the current team is never the one of authoring time.
 */
export function useRequestFieldOptions(fields: RequestField[], open: boolean) {
  const [listValues, setListValues] = useState<Record<string, RequestOption[]>>({});
  const queryStates = useAppBuilderStore(s => s.queryStates);

  const listNames = Array.from(new Set(fields.map(f => f.mappingList).filter((n): n is string => typeof n === 'string' && !!n)));
  const missingLists = listNames.filter(name => !listValues[name]).join('\n');
  useEffect(() => {
    if (!open || !missingLists) return;
    let aborted = false;
    (async () => {
      try {
        const allLists = await MappingListService.getAllMappingLists();
        if (aborted) return;
        const fresh: Record<string, RequestOption[]> = {};
        for (const name of missingLists.split('\n')) {
          const list = allLists.find((l: any) => l.name === name);
          fresh[name] = (list?.items || [])
            .filter((i: any) => i.isActive !== false)
            .map((i: any) => ({ value: String(i.sourceValue), label: String(i.displayValue || i.textValue || i.sourceValue) }));
        }
        setListValues(prev => ({ ...prev, ...fresh }));
      } catch {
        // Without the list the field stays empty - better than an invented choice.
      }
    })();
    return () => {
      aborted = true;
    };
  }, [open, missingLists]);

  const queryNames = Array.from(new Set(fields.map(f => f.optionsQuery).filter((n): n is string => typeof n === 'string' && !!n))).join('\n');
  useEffect(() => {
    if (!open || !queryNames) return;
    const store = useAppBuilderStore.getState();
    queryNames.split('\n').forEach(name => {
      if (store.pageQueries?.[name]) void store.runPageQuery(name, { force: true });
    });
  }, [open, queryNames]);

  /** The options of one field; dynamic ones are empty until they have loaded. */
  const optionsFor = useCallback(
    (field: RequestField): RequestOption[] => {
      if (field.optionsQuery) return queryOptions(queryStates?.[field.optionsQuery]?.data, field.valueField, field.labelField);
      if (field.mappingList) return listValues[field.mappingList] || [];
      return (field.options || []).map(o => (typeof o === 'string' ? { value: o, label: o } : { value: String(o.value), label: String(o.label ?? o.value) }));
    },
    [queryStates, listValues]
  );

  return optionsFor;
}
