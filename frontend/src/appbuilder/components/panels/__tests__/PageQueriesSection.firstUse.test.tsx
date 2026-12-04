import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import PageQueriesSection from '../PageQueriesSection';
import {useAppBuilderStore} from '../../../store';
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string,o?:any)=>o?.defaultValue||key,i18n:{language:'en',resolvedLanguage:'en'}})}));
// SQL, Cypher and the source kind are edited by administrators only (widget editor)
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => r === 'ADMIN' }) }));
afterEach(()=>{cleanup();act(()=>useAppBuilderStore.getState().resetPageQueries());vi.unstubAllGlobals();});
it('lets an author switch eager, first-use and manual loading without running the query',()=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 useAppBuilderStore.getState().setPageQueries([{name:'detail',datasetId:166,sql:'SELECT 1'}]);
 render(<PageQueriesSection datasets={[]}/>);
 fireEvent.click(screen.getByText('detail',{exact:true}));
 const firstUse=screen.getByRole('checkbox',{name:/^Load when a widget first uses the query/});
 const eager=screen.getByRole('checkbox',{name:'Run on page load'});
 expect(eager).toBeChecked();
 fireEvent.click(firstUse);
 expect(firstUse).toBeChecked();expect(eager).not.toBeChecked();
 expect(useAppBuilderStore.getState().pageQueries.detail).toMatchObject({loadOnFirstUse:true,runOnLoad:false});
 fireEvent.click(eager);
 expect(eager).toBeChecked();expect(firstUse).not.toBeChecked();
 fireEvent.click(eager);
 expect(eager).not.toBeChecked();expect(firstUse).not.toBeChecked();
 expect(fetch).not.toHaveBeenCalled();
});
