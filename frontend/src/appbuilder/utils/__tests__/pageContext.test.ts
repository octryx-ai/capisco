import {hasPageContext} from '../pageContext';
it('requires every configured source parameter, never a subset or whitespace',()=>{
  const settings={requiredPageParameters:'item, tenant, anchor'};
  expect(hasPageContext(settings,new URLSearchParams('item=A&tenant=83&anchor=123'))).toBe(true);
  expect(hasPageContext(settings,new URLSearchParams('item=A&tenant=83'))).toBe(false);
  expect(hasPageContext(settings,new URLSearchParams('item=%20&tenant=83&anchor=123'))).toBe(false);
});
it('leaves ordinary pages unchanged and fails closed for a malformed contract',()=>{
  expect(hasPageContext({},new URLSearchParams())).toBe(true);
  expect(hasPageContext({requiredPageParameters:'item,,tenant'},new URLSearchParams('item=A&tenant=83'))).toBe(false);
});
