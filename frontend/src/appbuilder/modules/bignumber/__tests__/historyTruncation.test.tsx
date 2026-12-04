import React from 'react';
import {cleanup,render,screen} from '@testing-library/react';
import {BigNumberComponent} from '../BigNumberComponent';

// "History truncated" only when the grouped points exceed the limit (12), not when several tenants form one point
let rows: any[] = [];
vi.mock('../../../utils/usePagePresentation',()=>({usePagePresentation:()=>({formatProfiles:{},presentationLoading:false})}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(_k:string,o?:any)=>(o?.defaultValue || _k).replace('{{shown}}',o?.shown).replace('{{all}}',o?.all)})}));
vi.mock('../../../hooks/usePageData',()=>({usePageQuery:()=>({exists:true,loading:false,error:null,truncated:false,data:rows})}));
afterEach(cleanup);
const month = (i: number) => `2026-${String(1 + (i % 12)).padStart(2, '0')}-01`.replace(/^2026/, String(2025 + Math.floor(i / 12)));
const renderMetric = () => render(<BigNumberComponent editMode={false} component={{id:'m',type:'bignumber',content:'',properties:{queryName:'q',
  trendField:'n',timeField:'month',agg:'sum',format:'integer',showSparkline:'true'}} as any}/>);

test('three tenants over ten months is not truncated',()=>{
  rows = Array.from({length: 10}, (_, i) => [1, 2, 3].map(tenant => ({month: month(i), tenant, n: tenant}))).flat();
  renderMetric();
  expect(screen.queryByText(/History truncated/)).toBeNull();
});

test('more grouped points than the limit names the grouped counts',()=>{
  rows = Array.from({length: 15}, (_, i) => [1, 2].map(tenant => ({month: month(i), tenant, n: tenant}))).flat();
  renderMetric();
  expect(screen.getByText('History truncated to the last 12 of 15 points.')).toBeInTheDocument();
});
