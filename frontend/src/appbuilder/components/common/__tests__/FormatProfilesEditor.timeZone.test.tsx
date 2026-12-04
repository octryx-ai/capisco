import React from 'react';
import { render,screen,fireEvent } from '@testing-library/react';
import { FormatProfilesEditor } from '../FormatProfilesEditor';
import { validFormatProfiles } from '../../../utils/formatProfiles';
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string,options:any={})=>options.defaultValue||key})}));
vi.mock('../MappingListPicker',()=>({MappingListPicker:()=>null}));
it('makes a shared timestamp zone configurable without writing defaults on open',()=>{
 const onChange=vi.fn();const initial={created:{format:'timestamp' as const,dateFormat:'dd.MM.yyyy HH:mm'}};
 const view=render(<FormatProfilesEditor value={initial} onChange={onChange}/>);
 expect(screen.getByRole('textbox',{name:'Display time zone'})).toHaveValue('');expect(onChange).not.toHaveBeenCalled();
 fireEvent.change(screen.getByRole('textbox',{name:'Display time zone'}),{target:{value:'Europe/Paris'}});
 const saved=validFormatProfiles(JSON.parse(JSON.stringify(onChange.mock.calls[0][0])));
 expect(saved.created.timeZone).toBe('Europe/Paris');
 view.rerender(<FormatProfilesEditor value={saved} onChange={onChange}/>);
 expect(screen.getByRole('textbox',{name:'Display time zone'})).toHaveValue('Europe/Paris');
 view.rerender(<FormatProfilesEditor value={{created:{...saved.created,timeZone:'invalid'}}} onChange={onChange}/>);
 expect(screen.getByRole('alert')).toHaveTextContent('Invalid IANA time zone.');
 expect(screen.getByRole('textbox',{name:'Display time zone'})).toHaveAttribute('aria-invalid','true');
});
