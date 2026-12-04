import React from 'react';
import {render,screen,act} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
vi.mock('../../components/Layout/Sidebar',()=>({default:({sidebarOpen}:any)=><span data-testid="sidebar">{String(sidebarOpen)}</span>}));
vi.mock('../../components/Layout/Header',()=>({default:()=>null}));
vi.mock('../../components/Layout/Footer',()=>({default:()=>null}));
vi.mock('../../components/Layout/TenantNotice',()=>({default:()=>null}));
vi.mock('../../context/AuthContext',()=>({useAuth:()=>({user:null})}));
vi.mock('../AssistantProvider',()=>({AssistantProvider:({children}:any)=>children}));
import Layout from '../../components/Layout/Layout';
it('collapses the existing sidebar on assistant mobile entry and resize, without reopening on desktop',()=>{
  let matches=false;let change:()=>void=()=>{};
  const media={get matches(){return matches;},addEventListener:(_:string,listener:()=>void)=>{change=listener;},removeEventListener:vi.fn()};
  vi.stubGlobal('matchMedia',()=>media);
  render(<MemoryRouter initialEntries={['/assistant']}><Layout/></MemoryRouter>);
  expect(screen.getByTestId('sidebar')).toHaveTextContent('true');
  act(()=>{matches=true;change();});expect(screen.getByTestId('sidebar')).toHaveTextContent('false');
  act(()=>{matches=false;change();});expect(screen.getByTestId('sidebar')).toHaveTextContent('false');
  vi.unstubAllGlobals();
});
it.each(['/assistant','/assistant-settings','/appbuilder/81/view','/order-management/sales-analysis'])('collapses immediately on fresh mobile %s',route=>{
  vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  render(<MemoryRouter initialEntries={[route]}><Layout/></MemoryRouter>);
  expect(screen.getByTestId('sidebar')).toHaveTextContent('false');vi.unstubAllGlobals();
});
