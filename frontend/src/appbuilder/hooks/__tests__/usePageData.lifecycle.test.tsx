import {act,cleanup,renderHook,waitFor} from '@testing-library/react';
import {usePageDataBridge,usePageQuery} from '../usePageData';
import {useRecordSource} from '../useRecordSource';
import {useAppBuilderStore} from '../../store';

vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string,o?:any)=>o?.defaultValue || key})}));
const defs=[{name:'q',datasetId:67,sql:'SELECT 1 AS value'}];
const component={id:'summary',type:'recordsummary',content:'',properties:{queryName:'q',requireUnique:true}} as any;
afterEach(()=>{cleanup();act(()=>useAppBuilderStore.getState().resetPageQueries());vi.unstubAllGlobals();});

test('a named query stays loading until the delayed source finishes; a genuine empty result is then empty',async()=>{
 let resolve!:(v:any)=>void;
 vi.stubGlobal('fetch',vi.fn(()=>new Promise(r=>{resolve=r;})));
 const {result}=renderHook(()=>{usePageDataBridge(defs);return{query:usePageQuery('q'),record:useRecordSource(component,false,{})};});
 expect(result.current.query.loading).toBe(true);
 expect(result.current.record.loading).toBe(true);
 expect(result.current.record.error).toBeNull();
 await waitFor(()=>expect(resolve).toBeDefined());
 await act(async()=>resolve({ok:true,headers:new Headers(),json:async()=>({rows:[],columns:[]})}));
 await waitFor(()=>expect(result.current.query.loading).toBe(false));
 expect(result.current.record.row).toBeNull();
 expect(result.current.record.emptyText).toBe('No data for the selected filters');
});

test('an asynchronous permission failure is an error rather than an empty success',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:false,status:403,text:async()=>''})));
 const {result}=renderHook(()=>{usePageDataBridge(defs);return usePageQuery('q');});
 await waitFor(()=>expect(result.current.error).toMatch(/permission/));
 expect(result.current.loading).toBe(false);
});
