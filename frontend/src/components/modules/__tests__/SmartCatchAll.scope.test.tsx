import React, {useEffect} from 'react';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, useLocation, useNavigate} from 'react-router-dom';
import SmartCatchAll from '../SmartCatchAll';

const fixture=vi.hoisted(()=>({moduleGet:vi.fn(),pageReads:vi.fn(),headers:()=>({}),backend:()=>'/api-base'}));
vi.mock('axios',()=>({default:{get:fixture.moduleGet}}));
vi.mock('../../../context/AuthContext',()=>({useAuth:()=>({getApiHeaders:fixture.headers,getBackendUrl:fixture.backend})}));
vi.mock('../../../utils/apiCache',()=>({cachedGet:async(url:string)=>url.includes('applications/mine')
 ? [{id:34,name:'Order Management'}]
 : [{id:78,applicationId:34,slug:'orders'},{id:90,applicationId:34,slug:'order'}]}));
vi.mock('../ModuleHost',()=>({default:()=> <div>Module</div>}));
vi.mock('../../Layout/NotFound/NotFound',()=>({default:()=> <div>Not found</div>}));
vi.mock('../../../appbuilder/AppBuilderViewer',()=>{
 const ViewerStub=({pageIdOverride}:{pageIdOverride:string})=>{
  const location=useLocation();
  useEffect(()=>{fixture.pageReads(pageIdOverride,location.search);},[pageIdOverride,location.search]);
  return <output data-testid="page">{pageIdOverride}:{location.search}</output>;
 };
 return {default:ViewerStub};
});
const Harness=()=>{
 const navigate=useNavigate();
 return <><button onClick={()=>navigate('/order-management/order?tenant_id=58&order_id=next')}>Next page</button>
  <button onClick={()=>navigate('/order-management/orders?tenant_id=58')}>Same page</button><SmartCatchAll/></>;
};
beforeEach(()=>{fixture.moduleGet.mockReset();fixture.pageReads.mockReset();sessionStorage.clear();});
afterEach(cleanup);
const start=async()=>{
 fixture.moduleGet.mockResolvedValueOnce({data:[]});
 render(<MemoryRouter initialEntries={['/order-management/orders?tenant_id=57']}><Harness/></MemoryRouter>);
 await waitFor(()=>expect(screen.getByTestId('page')).toHaveTextContent('78:?tenant_id=57'));
};
test('a pending different friendly route unmounts the prior page before it can consume new parameters',async()=>{
 await start();let finish!:(value:unknown)=>void;
 fixture.moduleGet.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 fireEvent.click(screen.getByRole('button',{name:'Next page'}));
 expect(screen.queryByTestId('page')).not.toBeInTheDocument();
 expect(fixture.pageReads).not.toHaveBeenCalledWith('78','?tenant_id=58&order_id=next');
 await act(async()=>finish({data:[]}));
 await waitFor(()=>expect(screen.getByTestId('page')).toHaveTextContent('90:?tenant_id=58&order_id=next'));
 expect(fixture.pageReads.mock.calls.map(args=>args[0])).toEqual(['78','90']);
});
test('changing parameters of the same resolved page keeps its correct page ID without another lookup',async()=>{
 await start();fireEvent.click(screen.getByRole('button',{name:'Same page'}));
 await waitFor(()=>expect(screen.getByTestId('page')).toHaveTextContent('78:?tenant_id=58'));
 expect(fixture.moduleGet).toHaveBeenCalledTimes(1);
});
test('an unknown route never leaves the previous page visible',async()=>{
 await start();
 fixture.moduleGet.mockRejectedValueOnce(new Error('Catalog unavailable'));
 fireEvent.click(screen.getByRole('button',{name:'Next page'}));
 expect(screen.queryByTestId('page')).not.toBeInTheDocument();
 await waitFor(()=>expect(screen.getByText('Not found')).toBeInTheDocument());
 expect(fixture.pageReads).toHaveBeenCalledTimes(1);
});
