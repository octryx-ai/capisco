import React from 'react';
import {render,screen,cleanup,act} from '@testing-library/react';
import {it,expect,afterEach,describe} from 'vitest';
import {ConditionalContainer,isShown} from '../ConditionalContainer';
import {useAppBuilderStore} from '../../../store';
import {setPageParam} from '../../../utils/pageParams';

afterEach(()=>{cleanup();(window as any).appBuilderPageParams={};useAppBuilderStore.getState().deleteGlobalVariable('check');});
describe('container visibleWhen',()=>{
  it('treats empty, false, 0 and null as hidden',()=>{
    expect([undefined,null,false,0,'',' ','false','0','null','undefined'].map(isShown)).toEqual(Array(10).fill(false));
    expect([true,1,'x','op-1'].map(isShown)).toEqual([true,true,true,true]);
  });
  it('follows page parameters',()=>{
    (window as any).appBuilderPageParams={};
    render(<ConditionalContainer when="{{params.modelOperationId}}"><p>Operation</p></ConditionalContainer>);
    expect(screen.queryByText('Operation')).toBeNull();
    act(()=>{setPageParam('modelOperationId','op-1');});
    expect(screen.getByText('Operation')).toBeTruthy();
  });
  it('reads Builder variables such as a button result',()=>{
    render(<ConditionalContainer when="{{ variables.check && variables.check.ready === false }}"><p>Open items</p></ConditionalContainer>);
    expect(screen.queryByText('Open items')).toBeNull();
    act(()=>{useAppBuilderStore.getState().setGlobalVariable('check',{ready:false});});
    expect(screen.getByText('Open items')).toBeTruthy();
  });
});

describe('widget visibleWhen',()=>{
  it('hides a widget while its binding is falsy, the editor always shows it',async()=>{
    const {BoundRender}=await import('../BoundRender');
    const module={render:(p:any)=><span>{p.component.content}</span>} as any;
    const widget=(visibleWhen:string)=>({id:'w',type:'text',content:'Supervised',properties:{visibleWhen}}) as any;
    (window as any).appBuilderPageParams={};
    const view=render(<BoundRender module={module} rprops={{component:widget('{{params.supervised}}'),editMode:false} as any}/>);
    expect(screen.queryByText('Supervised')).toBeNull();
    act(()=>{setPageParam('supervised','true');});
    expect(screen.getByText('Supervised')).toBeTruthy();
    view.unmount();
    render(<BoundRender module={module} rprops={{component:widget('{{params.nothing}}'),editMode:true} as any}/>);
    expect(screen.getByText('Supervised')).toBeTruthy();
  });
});
