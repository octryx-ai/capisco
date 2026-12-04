import axios from 'axios';
import {fetchSharedThemes,invalidateSharedThemes} from '../theme';
vi.mock('axios',()=>({default:{get:vi.fn()}}));
beforeEach(()=>{invalidateSharedThemes();vi.mocked(axios.get).mockReset()});
test('concurrent widgets share one request and subsequent reads share its result',async()=>{
 vi.mocked(axios.get).mockResolvedValue({data:[{id:1,tokens:'{}'}]});
 const values=await Promise.all(Array.from({length:40},()=>fetchSharedThemes()));
 expect(axios.get).toHaveBeenCalledTimes(1);expect(values.every(v=>v[0].id===1)).toBe(true);
 await fetchSharedThemes();expect(axios.get).toHaveBeenCalledTimes(1);
});
test('an edit invalidates the earlier in-flight response, which cannot replace the fresh cache',async()=>{
 let finishOld!:(value:any)=>void;
 vi.mocked(axios.get).mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve}));
 const stale=fetchSharedThemes();const event=new Event('appbuilder-theme-changed');
 invalidateSharedThemes(event);invalidateSharedThemes(event);
 vi.mocked(axios.get).mockResolvedValue({data:[{id:2,tokens:'{"formatProfiles":{}}'}]});
 const fresh=await fetchSharedThemes();finishOld({data:[{id:1}]});await stale;
 expect(await fetchSharedThemes()).toEqual(fresh);expect(axios.get).toHaveBeenCalledTimes(2);
});
