import React from 'react';
import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {TableHeader} from '../components/TableHeader';
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(_key:string,options:any)=>options?.defaultValue || _key})}));
it('offers the same user column control on Default without requiring a filter panel or administrator',()=>{
 const open=vi.fn();render(<TableHeader title="Tickets" rowCount={1} columnCount={2} loading={false} onRefresh={()=>{}} onColumnSettings={open}/>);
 fireEvent.click(screen.getByRole('button',{name:'Column settings'}));expect(open).toHaveBeenCalledOnce();
 expect(screen.getByText('Columns')).toBeInTheDocument();
});
it('does not advertise a chooser when there are no administrator-configured eligible fields',()=>{
 render(<TableHeader title="Legacy" rowCount={1} columnCount={2} loading={false} onRefresh={()=>{}}/>);
 expect(screen.queryByRole('button',{name:'Column settings'})).toBeNull();
});
