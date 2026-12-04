import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../Sidebar';
import { registerDynamicTab } from '../../../appbuilder/utils/dynamicTabs';

const { read, auth } = vi.hoisted(() => ({
  read: vi.fn(),
  auth: {getApiHeaders: () => ({}), getBackendUrl: () => '/fixture'}
}));
vi.mock('../../../utils/apiCache', () => ({cachedGet: read}));
vi.mock('../../../context/AuthContext', () => ({useAuth: () => auth}));
vi.mock('../../../assistant/AssistantState', () => ({useAssistant: () => ({visible:false})}));
vi.mock('../../../hooks/useDynamicTranslation', () => ({default: () => ({translate: (_key:string, fallback:string) => fallback})}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t:(key:string) => key})}));

// Invented metadata deliberately uses an unrelated ID. Navigation must resolve its owner from the menu.
const platform = {id:701,name:'Platform',startPath:'/appbuilder',menu:[{id:702,type:'section',title:'System',visible:true,children:[
  {id:703,type:'item',title:'Instance design',translationKey:'instanceDesign.title',visible:true,path:'/instance-design',icon:'Palette'},
  {id:704,type:'item',title:'Users',visible:true,path:'/users'}
]}]};
const sales = {id:34,name:'Sales',startPath:'/sales/orders',menu:[{id:35,type:'section',title:'Sales menu',visible:true,children:[
  {id:36,type:'item',title:'Orders',visible:true,path:'/sales/orders'}
]}]};
const show = (path:string, apps:any[] = [sales,platform], roles = ['ADMIN']) => {
  read.mockImplementation((url:string) => Promise.resolve(url.endsWith('/mine') ? apps : []));
  return render(<MemoryRouter initialEntries={[path]}><Sidebar sidebarOpen toggleSidebar={() => {}} setActiveMenu={() => {}} user={{roles}} /></MemoryRouter>);
};
beforeEach(() => {read.mockReset();sessionStorage.clear();});

it('renders the single managed Platform entry and preserves its context after direct entry and reload', async () => {
  sessionStorage.setItem('currentAppId','34');
  const view=show('/instance-design');
  const link=await screen.findByRole('link',{name:'Instance design',exact:true});
  expect(link.closest('nav')).toBeTruthy();
  expect(screen.getAllByRole('link',{name:'Instance design',exact:true})).toHaveLength(1);
  expect(link.getAttribute('aria-current')).toBe('page');
  expect(screen.getByText('Users')).toBeTruthy();
  expect(screen.queryByRole('link',{name:'Orders',exact:true})).toBeNull();
  await waitFor(() => expect(sessionStorage.getItem('currentAppId')).toBe('701'));
  view.unmount();show('/instance-design');
  await screen.findByRole('link',{name:'Instance design',exact:true});
  expect(sessionStorage.getItem('currentAppId')).toBe('701');
});

it('enters instance design through the existing Platform menu and shows no detached link in a business app', async () => {
  const view=show('/sales/orders');
  await screen.findByRole('link',{name:'Orders',exact:true});
  expect(screen.queryByRole('link',{name:'Instance design',exact:true})).toBeNull();
  view.unmount();show('/appbuilder');
  fireEvent.click(await screen.findByRole('link',{name:'Instance design',exact:true}));
  await waitFor(() => expect(screen.getByRole('link',{name:'Instance design',exact:true}).getAttribute('aria-current')).toBe('page'));
  expect(screen.getByText('Users')).toBeTruthy();
  expect(sessionStorage.getItem('currentAppId')).toBe('701');
});

it('does not synthesize instance design or another Platform application when metadata does not permit it', async () => {
  show('/sales/orders',[sales],['USER']);
  await screen.findByRole('link',{name:'Orders',exact:true});
  expect(screen.queryByRole('link',{name:'Instance design',exact:true})).toBeNull();
  expect(screen.queryByText('Platform')).toBeNull();
});

 it('renders dynamic titles as text and exposes the full title in the tooltip', async () => {
  sessionStorage.setItem('currentAppId','34');
  const title='Record <img src=x onerror=alert(1)> 9223372036854775807';
  registerDynamicTab({path:'/sales/workspace?event_id=123',title});
  show('/sales/workspace?event_id=123');
  const link=await screen.findByRole('link',{name:title,exact:true});
  expect(link.getAttribute('title')).toBe(title);
  expect(link.getAttribute('href')).toBe('/sales/workspace?event_id=123');
  expect(link.querySelector('img')).toBeNull();
 });

 it('loads only the active application navigation and never fetches /api/menu inside an active app', async () => {
  show('/sales/orders');
  await screen.findByRole('link',{name:'Orders',exact:true});
  const calledUrls = read.mock.calls.map((c:any[]) => String(c[0]));
  expect(calledUrls.some((u:string) => u.endsWith('/api/applications/mine'))).toBe(true);
  expect(calledUrls.some((u:string) => u.endsWith('/api/menu'))).toBe(false);
 });
