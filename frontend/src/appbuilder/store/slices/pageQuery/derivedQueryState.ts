import { tileLimit } from '../../../utils/rowLimit';
import type { QueryState } from '../globalStateSlice';
import type { PageQueryDef } from './pageQueryDef';

/** A declarative, exact-match projection; never evaluates expressions or code. */
export function deriveQueryState(def:PageQueryDef, parent:QueryState):QueryState {
  const rows:Record<string, any>[]=Array.isArray(parent.data)?parent.data:[];
  const filters=Object.entries(def.derive?.where || {});
  const search=def.derive?.search;
  const needle=search&&Array.isArray(search.fields)?String((window as any).appBuilderPageFilters?.[search.filter] ?? '').trim().toLocaleLowerCase():'';
  const matched=rows.filter(row=>row && filters.every(([field,value])=>Object.prototype.hasOwnProperty.call(row,field) && row[field]===value)
    && (!needle || search!.fields.map(field=>row[field]===null||row[field]===undefined?'':String(row[field])).join(' ').toLocaleLowerCase().includes(needle)));
  const limit=tileLimit(def.limit);
  const selected=limit===null?matched:matched.slice(0,limit);
  const columns=def.derive?.columns;
  const data=columns?selected.map(row=>Object.fromEntries(Object.entries(columns).map(([target,source])=>[target,row[source]]))):selected;
  return {...parent,data,rowCount:data.length,limit,truncated:Boolean(parent.truncated || limit!==null && matched.length>limit)};
}
