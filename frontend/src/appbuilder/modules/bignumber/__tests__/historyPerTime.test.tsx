import React from 'react';
import {cleanup,render,screen} from '@testing-library/react';
import {BigNumberComponent} from '../BigNumberComponent';

// one row per tenant and month: the history sums the tenants per month, the hero number is the last month
vi.mock('../../../utils/usePagePresentation',()=>({usePagePresentation:()=>({formatProfiles:{},presentationLoading:false})}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(_k:string,o?:any)=>o?.defaultValue || _k})}));
vi.mock('../../../hooks/usePageData',()=>({usePageQuery:()=>({exists:true,loading:false,error:null,truncated:false,data:[
  {month:'2026-09-01',n:10,d:100},{month:'2026-09-01',n:5,d:50},{month:'2026-10-01',n:20,d:100},{month:'2026-10-01',n:10,d:50}]})}));
afterEach(cleanup);
test('rows of one point in time are combined before the history and the comparison',()=>{
  render(<BigNumberComponent editMode={false} component={{id:'m',type:'bignumber',content:'',properties:{queryName:'q',trendField:'n',timeField:'month',
    agg:'sum',format:'integer',showSparkline:'false'}} as any}/>);
  expect(screen.getByText('30')).toBeInTheDocument();
  expect(screen.getByText(/\+100/)).toBeInTheDocument();
});
