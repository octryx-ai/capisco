import type { AppBuilderStore } from '../../types';
import type { QueryState } from '../globalStateSlice';
import type { PageQueryDef } from './pageQueryDef';
import { deriveQueryState } from './derivedQueryState';

/** Keeps the states of derived queries in step with their sources; unchanged inputs are not recomputed. */
export const createDerivedQuerySync = (get: () => AppBuilderStore, rootOf: (name:string) => string) => {
  const derivedInputs=new Map<string,{definition:PageQueryDef;parent:QueryState;bindings:string}>();
  const emptySource:QueryState={data:[],isLoading:false,error:null,lastRun:null};
  const syncDerived=()=>{
    const done=new Set<string>();
    const sync=(name:string):QueryState|undefined => {
      const def=get().pageQueries[name];
      if(!def?.derive || done.has(name))return get().getQueryState?.(name);
      rootOf(name);sync(def.derive.from);done.add(name);
      const parent=get().getQueryState?.(def.derive.from) || emptySource;
      const bindings=JSON.stringify([def.derive.search?(window as any).appBuilderPageFilters?.[def.derive.search.filter] ?? null:null]);
      const previous=derivedInputs.get(name);
      if(previous?.definition===def && previous.parent===parent && previous.bindings===bindings)return get().getQueryState?.(name);
      derivedInputs.set(name,{definition:def,parent,bindings});
      const state=deriveQueryState(def,parent);get().setQueryState?.(name,state);return state;
    };
    for(const def of Object.values(get().pageQueries))if(def.derive) {
      try {sync(def.name);}catch(error) {
        get().setQueryState?.(def.name,{data:[],isLoading:false,error:(error as Error).message,lastRun:null,phase:'error'});
      }
    }
  };
  return {
    syncDerived,
    forgetDerived: (name:string) => { derivedInputs.delete(name); },
    clearDerived: () => derivedInputs.clear()
  };
};
