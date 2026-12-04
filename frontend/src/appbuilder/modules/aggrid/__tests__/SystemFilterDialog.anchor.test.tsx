import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SystemFilterDialog } from '../components/SystemFilterDialog';

vi.mock('react-i18next', () => ({useTranslation: () => ({t:(key:string) => key})}));
vi.mock('../../../services/mappingListCache', () => ({useMappingItems: () => []}));
vi.mock('../../../utils/tenants', () => ({useTenants: () => [], tenantOptions: () => []}));

it('edits and reloads a source-relative period without dropping its source, zone or future options', () => {
  const save = vi.fn();
  const filter:any = {column:'createdon', type:'timestamp', operator:'between', value:{type:'relative',
    from:{type:'PageTimestamp', parameter:'source_epoch', offsetDays:-7, timeZone:'Europe/Paris', future:'retain'},
    to:{type:'PageTimestamp', parameter:'source_epoch', offsetDays:0, timeZone:'Europe/Paris', edge:'endOfDay'}}};
  const view = render(<SystemFilterDialog filter={filter} onSave={save} onCancel={() => {}}/>);
  fireEvent.change(screen.getAllByLabelText('filter.offsetDays')[0], {target:{value:'-14'}});
  fireEvent.change(screen.getAllByLabelText('filter.anchorEdge')[1], {target:{value:'endOfDay'}});
  fireEvent.click(screen.getByRole('button', {name:'OK', exact:true}));
  const updated = save.mock.calls[0][0];
  expect(updated.value.from).toMatchObject({...filter.value.from, offsetDays:-14});
  expect(updated.value.to).toMatchObject(filter.value.to);
  view.unmount();
  render(<SystemFilterDialog filter={updated} onSave={save} onCancel={() => {}}/>);
  expect((screen.getAllByLabelText('filter.offsetDays')[0] as HTMLInputElement).value).toBe('-14');
  expect((screen.getAllByLabelText('filter.anchorEdge')[1] as HTMLSelectElement).value).toBe('endOfDay');
});
