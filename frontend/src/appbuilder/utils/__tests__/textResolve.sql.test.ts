import i18next from 'i18next';
import { substituteVarsSql, hasUnresolvedVars } from '../textResolve';

/**
 * Placeholders are inserted into the SQL as text - and a valid literal has to
 * come out of it. Both directions have gone wrong before:
 * unquoted UUIDs ("trailing junk after numeric literal") and blindly quoted
 * numbers on time columns ("date/time field value out of range").
 */
describe('substituteVarsSql', () => {
  beforeEach(() => {
    (window as any).appBuilderPageParams = {};
    (window as any).appBuilderPageFilters = {};
  });

  it('quotes text values', () => {
    const sql = substituteVarsSql('WHERE ID = ${uuid}', { uuid: '00000000-0000-4000-8000-000000000004' });
    expect(sql).toBe("WHERE ID = '00000000-0000-4000-8000-000000000004'");
  });

  it('leaves numbers unquoted', () => {
    expect(substituteVarsSql('WHERE TS = ${ts}', { ts: 1752834261000 })).toBe('WHERE TS = 1752834261000');
    expect(substituteVarsSql('WHERE TS = ${ts}', { ts: '1752834261000' })).toBe('WHERE TS = 1752834261000');
  });

  it('does not quote twice when the template already has quotes', () => {
    const sql = substituteVarsSql("WHERE NAME = '${name}'", { name: 'Smith' });
    expect(sql).toBe("WHERE NAME = 'Smith'");
  });

  it('doubles single quotes inside the value', () => {
    expect(substituteVarsSql('WHERE NAME = ${name}', { name: "O'Brien" })).toBe("WHERE NAME = 'O''Brien'");
  });

  it('replaces missing values with nothing', () => {
    expect(substituteVarsSql('WHERE ID = ${missing}', {})).toBe('WHERE ID = ');
  });
});

describe('hasUnresolvedVars', () => {
  beforeEach(() => {
    (window as any).appBuilderPageParams = {};
    (window as any).appBuilderPageFilters = {};
  });

  it('reports missing row fields', () => {
    expect(hasUnresolvedVars('WHERE ID = ${order_id}', {})).toBe(true);
    expect(hasUnresolvedVars('WHERE ID = ${order_id}', { order_id: 'abc' })).toBe(false);
  });

  it('reports missing page parameters', () => {
    expect(hasUnresolvedVars('WHERE ID = ${param.orderId}', null)).toBe(true);
    (window as any).appBuilderPageParams = { orderId: '1001' };
    expect(hasUnresolvedVars('WHERE ID = ${param.orderId}', null)).toBe(false);
  });

  it('treats an empty filter as valid - the search bar may be empty', () => {
    expect(hasUnresolvedVars("WHERE NULLIF('${filter.productid}','') IS NULL", null)).toBe(false);
  });
});

describe('current username is a filter value, independently of selected row data',()=>{
  afterEach(()=>localStorage.removeItem('user_data'));
  it('escapes the account name and does not accept a selected-row impersonation',()=>{
    localStorage.setItem('user_data',JSON.stringify({username:"O'Brien"}));
    const query="SELECT * FROM tickets WHERE assignee='${user.username}'";
    expect(substituteVarsSql(query,{'user.username':'someone-else'})).toBe("SELECT * FROM tickets WHERE assignee='O''Brien'");
    expect(hasUnresolvedVars(query,null)).toBe(false);
  });
  it('does not issue a mine query without current account information',()=>{
    localStorage.removeItem('user_data');
    expect(hasUnresolvedVars("WHERE assignee='${user.username}'",null)).toBe(true);
  });
  it('resolves every ${user.<path>} from the signed-in user, never from the selected row',()=>{
    localStorage.setItem('user_data',JSON.stringify({username:'editor',tenant:{id:57}}));
    const query="WHERE tenant_id=${user.tenant.id}";
    expect(substituteVarsSql(query,{'user.tenant.id':7})).toBe('WHERE tenant_id=57');
    expect(hasUnresolvedVars(query,null)).toBe(false);
    expect(hasUnresolvedVars("WHERE x='${user.missing}'",null)).toBe(true);
  });
});

describe('${user.language}', () => {
  // Queries pick their readable texts by the viewer's language; a wrong or missing value would show French to an
  // English viewer (or break the query when the placeholder stayed in the SQL).
  test('is the two-letter language the viewer has chosen, never empty', async () => {
    const sql = "SELECT if('${user.language}' = 'en', 'Order', 'Commande')";
    if (!i18next.isInitialized) await i18next.init({ lng: 'fr', resources: {} });
    await i18next.changeLanguage('en-GB');
    expect(substituteVarsSql(sql, {})).toBe("SELECT if('en' = 'en', 'Order', 'Commande')");
    await i18next.changeLanguage('fr');
    expect(substituteVarsSql(sql, {})).toBe("SELECT if('fr' = 'en', 'Order', 'Commande')");
    expect(hasUnresolvedVars(sql, {})).toBe(false);
  });
});


describe('${t:key}', () => {
  // Query texts come from translation keys, so any registered language works without touching the SQL. The text
  // is a literal: a quote in a translation must not end it.
  test('is the translation in the viewer language, quote-safe, and never an unresolved placeholder', async () => {
    const sql = "SELECT '${t:query.test.owner}' AS label";
    if (!i18next.isInitialized) await i18next.init({ lng: 'en', resources: {} });
    i18next.addResource('en', 'translation', 'query.test.owner', "Customer's order");
    i18next.addResource('es', 'translation', 'query.test.owner', 'Pedido del cliente');
    await i18next.changeLanguage('en');
    expect(substituteVarsSql(sql, {})).toBe("SELECT 'Customer''s order' AS label");
    await i18next.changeLanguage('es');
    expect(substituteVarsSql(sql, {})).toBe("SELECT 'Pedido del cliente' AS label");
    expect(hasUnresolvedVars(sql, {})).toBe(false);
  });
});
