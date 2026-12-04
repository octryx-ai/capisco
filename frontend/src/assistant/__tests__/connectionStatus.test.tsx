import React from 'react';
import {render,screen} from '@testing-library/react';
const fixture=vi.hoisted(()=>({api:vi.fn(),refresh:vi.fn()}));
vi.mock('../api',()=>({assistantApi:fixture.api}));
vi.mock('../AssistantState',()=>({useAssistant:()=>({refresh:fixture.refresh})}));
vi.mock('../../appbuilder/utils/backend',()=>({getBackendUrl:()=>'',getAuthHeaders:()=>({})}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string,o?:{defaultValue?:string})=>o?.defaultValue ?? key})}));
import Settings from '../AssistantAccessSettings';
const policy={configuration:{revision:0,rules:[],userDefault:'a',adminDefault:'a'},catalog:[{alias:'a',label:'A',region:'EU'}]};
beforeEach(()=>{fixture.api.mockReset();vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>[]})));});
afterEach(()=>vi.unstubAllGlobals());
const withCapabilities=(capabilities:unknown)=>fixture.api.mockImplementation(async(p:string)=>p==='/capabilities'?capabilities:policy);
it('says the assistant is hidden while the gateway is not configured, without any address',async()=>{
  withCapabilities({enabled:true,ready:false,state:'NOT_CONFIGURED',models:[],gatewayUrl:'http://secret.internal'});
  render(<Settings/>);
  expect(await screen.findByText('Not configured')).toBeInTheDocument();
  expect(screen.getByText('The assistant is hidden for users until it is configured.')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('secret.internal');
});
it('shows ready with the offered model aliases',async()=>{
  withCapabilities({enabled:true,ready:true,state:'READY',models:[{alias:'fast'}],defaultModel:'fast'});
  render(<Settings/>);
  expect(await screen.findByText('Ready')).toBeInTheDocument();
  expect(screen.getByText('fast')).toBeInTheDocument();
});
it('treats an older backend without state as unknown',async()=>{
  withCapabilities({enabled:true,models:[]});
  render(<Settings/>);
  expect(await screen.findByText('Unknown')).toBeInTheDocument();
  expect(screen.getByText('This backend does not report the connection state yet.')).toBeInTheDocument();
});
