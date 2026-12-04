import {act,cleanup,renderHook,waitFor} from '@testing-library/react';
import {useTableData} from '../hooks/useTableData';

vi.mock('../../../store',()=>({useAppBuilderStore:{getState:()=>({pageQueries:{}})}}));
vi.mock('../../../utils/backend',()=>({getBackendUrl:()=>'/backend',getAuthHeaders:()=>({})}));
const response=(rows:any[])=>({ok:true,json:async()=>({rows,hasMore:false})});
const setup=(extra:any={})=>{
 const setters={setRowData:vi.fn(),setError:vi.fn(),setLoading:vi.fn(),setColumnDataTypes:vi.fn()};
 const args={component:{id:'grid',dataset:166,properties:{query:'SELECT scoped_data'}},editMode:false,
  applyFiltersToQuery:(q:string)=>q,buildQueryWithVisibleColumns:(q:string)=>q,
  requiredFiltersSatisfied:()=>({ok:true}),loadingRef:{current:false},...setters,...extra};
 return {...renderHook(()=>useTableData(args)),setters,args};
};
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});
test('unmount aborts the active SELECT and rejects a late response without writing to a departed grid',async()=>{
 let finish!:(value:any)=>void;const fetch=vi.fn(()=>new Promise(resolve=>{finish=resolve;}));vi.stubGlobal('fetch',fetch);
 const {result,unmount,setters,args}=setup();let load!:Promise<void>;
 act(()=>{load=result.current.loadData();});await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
 const signal=fetch.mock.calls[0][1].signal;expect(signal.aborted).toBe(false);
 unmount();expect(signal.aborted).toBe(true);expect(args.loadingRef.current).toBe(false);
 const loadingCalls=setters.setLoading.mock.calls.length;
 await act(async()=>{finish(response([{key:'old-page'}]));await load;});
 expect(setters.setRowData).not.toHaveBeenCalled();expect(setters.setError).not.toHaveBeenCalledWith(expect.any(String));
 expect(setters.setLoading).toHaveBeenCalledTimes(loadingCalls);
});
test('unmount also cancels an asynchronous count after the visible page has finished',async()=>{
 let finishCount!:(value:any)=>void;
 const fetch=vi.fn().mockResolvedValueOnce(response([{key:'row'}]))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishCount=resolve;}));vi.stubGlobal('fetch',fetch);
 const state=vi.fn();const {result,unmount}=setup({serverPagination:{enabled:true,page:0,pageSize:25,sort:[],filterModel:null,
  columnType:()=> 'string',setTotal:vi.fn(),setPage:vi.fn(),setServerState:state,
  lastBaseQueryRef:{current:null},countBudgetMs:1000,slowCountRef:{current:null},countMode:'exact'}});
 await act(async()=>{await result.current.loadData();});expect(fetch).toHaveBeenCalledTimes(2);
 const countSignal=fetch.mock.calls[1][1].signal;expect(countSignal.aborted).toBe(false);
 const counted=result.current.whenCounted();unmount();expect(countSignal.aborted).toBe(true);
 const calls=state.mock.calls.length;
 await act(async()=>{finishCount(response([{__total:25}]));await counted;});
 expect(state).toHaveBeenCalledTimes(calls);
});
test('a genuine active-page network failure is still surfaced',async()=>{
 const fetch=vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));vi.stubGlobal('fetch',fetch);
 vi.spyOn(console,'error').mockImplementation(()=>{});const {result,setters,args}=setup();
 await act(async()=>{await result.current.loadData();});
 expect(setters.setError).toHaveBeenCalledWith('Failed to fetch');expect(args.loadingRef.current).toBe(false);
 expect(setters.setLoading).toHaveBeenLastCalledWith(false);
});
