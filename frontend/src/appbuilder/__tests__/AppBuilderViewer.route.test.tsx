import React from 'react';
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import AppBuilderViewer from '../AppBuilderViewer';

const fixture=vi.hoisted(()=>({navigate:vi.fn(),prefetch:vi.fn(),bridge:vi.fn(),
 state:{settings:{},setContainers:vi.fn(),setSettings:vi.fn(),setMode:vi.fn()}}));
vi.mock('react-router-dom',async original=>({...await original<any>(),useNavigate:()=>fixture.navigate}));
vi.mock('../../context/AuthContext',()=>({useAuth:()=>({getBackendUrl:()=>'/backend',getApiHeaders:()=>({}),user:{roles:[]}})}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string,options?:any)=>options?.defaultValue||key})}));
vi.mock('../store',()=>({useAppBuilderStore:(select:any)=>select(fixture.state)}));
vi.mock('../services/layoutPrefetch',()=>({prefetchFromLayout:fixture.prefetch}));
vi.mock('../hooks/usePageData',()=>({usePageDataBridge:fixture.bridge}));
vi.mock('../hooks/useRoutePageParams',()=>({useRoutePageParams:()=>true}));
vi.mock('../utils/selection',()=>({clearSelection:vi.fn(),clearFilters:vi.fn()}));
vi.mock('../utils/dynamicTabs',()=>({registerDynamicTab:vi.fn()}));
vi.mock('../events/EventManager',()=>({default:{setStore:vi.fn()}}));
vi.mock('../modules/customwidget/loadCustomWidgets',()=>({loadCustomWidgets:vi.fn()}));
vi.mock('../components/canvas',()=>({Canvas:()=> <div>Published canvas</div>}));
const payload={applicationName:'Help Desk',name:'Ticket',slug:'ticket',layoutJson:JSON.stringify({
 containers:[{id:'body',components:[]}],queries:[{name:'ticketContext',datasetId:166,sql:'SELECT ticket'}],settings:{}})};
beforeEach(()=>{
 fixture.navigate.mockReset();fixture.prefetch.mockReset();fixture.bridge.mockReset();
 Object.values(fixture.state).forEach(value=>{if(typeof value==='function')value.mockClear();});
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,status:200,json:async()=>payload})));
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
test('numeric route redirects before activating queries, prefetches or canvas consumers',async()=>{
 render(<MemoryRouter initialEntries={['/appbuilder/90/view?tenant_id=57&ticket_id=exact']}><Routes>
  <Route path="/appbuilder/:pageId/view" element={<AppBuilderViewer/>}/></Routes></MemoryRouter>);
 await waitFor(()=>expect(fixture.navigate).toHaveBeenCalledWith('/help-desk/ticket?tenant_id=57&ticket_id=exact',{replace:true}));
 expect(fixture.prefetch).not.toHaveBeenCalled();
 expect(fixture.state.setContainers.mock.calls.some(([containers])=>containers.length>0)).toBe(false);
 expect(fixture.bridge.mock.calls.every(([queries])=>queries.length===0)).toBe(true);
 expect(screen.queryByText('Published canvas')).not.toBeInTheDocument();
});
test('resolved friendly route publishes its own query definitions and canvas once',async()=>{
 render(<MemoryRouter initialEntries={['/help-desk/ticket?tenant_id=57&ticket_id=exact']}><AppBuilderViewer pageIdOverride="90"/></MemoryRouter>);
 await waitFor(()=>expect(screen.getByText('Published canvas')).toBeInTheDocument());
 expect(fixture.navigate).not.toHaveBeenCalled();expect(fixture.prefetch).toHaveBeenCalledTimes(1);
 expect(fixture.state.setContainers.mock.calls.filter(([containers])=>containers.length>0)).toHaveLength(1);
 expect(fixture.bridge.mock.calls.some(([queries,enabled])=>enabled&&queries[0]?.name==='ticketContext')).toBe(true);
});
test('the redirect to the friendly route keeps a "#section" deep link',async()=>{
 render(<MemoryRouter initialEntries={['/appbuilder/90/view?tenant_id=57&ticket_id=exact#prior-history']}><Routes>
  <Route path="/appbuilder/:pageId/view" element={<AppBuilderViewer/>}/></Routes></MemoryRouter>);
 await waitFor(()=>expect(fixture.navigate).toHaveBeenCalledWith('/help-desk/ticket?tenant_id=57&ticket_id=exact#prior-history',{replace:true}));
});
