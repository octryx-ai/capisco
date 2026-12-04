import {beforeAll,describe,expect,it} from 'vitest';
import {gridFilterTags} from '../utils/gridFilterTags';
import {toSqlFilter} from '../utils/filterModel';
import {initI18next} from '../../../../__tests__/support/translateMock';
import {FRENCH_TEXTS} from './frenchTexts';

beforeAll(async()=>{await initI18next('fr',FRENCH_TEXTS);});

const types:Record<string,string>={amount:'number',customer:'string',day:'date',at:'timestamp',active:'boolean'};
const options={columnType:(column:string)=>types[column]||'string',columnLabel:(column:string)=>column,language:'fr'};
const tag=(column:string,filter:unknown)=>gridFilterTags({[column]:filter},options)[0];

describe('the presentation follows the actual grid predicate',()=>{
  it.each([
    ['equals','=', 'equals'],['notEqual','≠','not_equals'],
    ['greaterThan','>','greater_than'],['greaterThanOrEqual','≥','greater_than_or_equal'],
    ['lessThan','<','less_than'],['lessThanOrEqual','≤','less_than_or_equal'],
  ])('keeps numeric %s and its real zero value', (kind,symbol,operator)=>{
    const result=tag('amount',{filterType:'number',type:kind,filter:0});
    expect(result).toMatchObject({filterType:kind,operator,value:0,label:`amount: ${symbol} 0`,source:'ag-grid'});
    if(kind!=='equals')expect(result.displayValue).toBe(`${symbol} 0`);
    else expect(result.displayValue).toBeUndefined();
  });

  it('keeps both range boundaries including zero, and describes exclusivity without changing execution',()=>{
    const model={filterType:'number',type:'inRange',filter:0,filterTo:10};
    expect(tag('amount',model)).toMatchObject({filterType:'inRange',operator:'between',
      value:{from:0,to:10},valueFrom:0,valueTo:10,displayValue:'> 0 ET < 10'});
    expect(gridFilterTags({amount:model},{...options,inRangeInclusive:()=>true})[0].displayValue).toBe('≥ 0 ET ≤ 10');
    expect(model).toEqual({filterType:'number',type:'inRange',filter:0,filterTo:10});
  });

  it.each([
    ['contains','contient','contains'],['notContains','ne contient pas','not_contains'],
    ['startsWith','commence par','starts_with'],['endsWith','se termine par','ends_with'],
  ])('keeps text %s rather than reporting every predicate as contains',(kind,verb,operator)=>{
    const result=tag('customer',{filterType:'text',type:kind,filter:'Example'});
    expect(result).toMatchObject({filterType:kind,operator,value:'Example',displayValue:`${verb} Example`});
  });

  it('retains exact equals values for the existing reference/mapping presentation',()=>{
    const result=tag('customer',{filterType:'text',type:'equals',filter:'D'});
    expect(result.value).toBe('D');expect(result.filterType).toBe('equals');
    expect(result.displayValue).toBeUndefined();
    expect(tag('customer',{filterType:'text',type:'notEqual',filter:'D'}).displayValue).toBe('≠ D');
  });

  it('includes blank and notBlank without requiring a truthy search value',()=>{
    expect(tag('amount',{filterType:'number',type:'blank'})).toMatchObject({filterType:'blank',value:null,displayValue:'est vide'});
    expect(tag('customer',{filterType:'text',type:'notBlank'})).toMatchObject({filterType:'notBlank',value:null,displayValue:'n\'est pas vide'});
  });

  it('describes date comparisons and ranges instead of claiming all dates are between',()=>{
    const before=tag('day',{filterType:'date',type:'lessThan',dateFrom:'2026-10-18 00:00:00'});
    expect(before).toMatchObject({filterType:'lessThan',operator:'less_than',value:'2026-10-18 00:00:00',displayValue:'< 18/10/2026'});
    expect(tag('day',{filterType:'date',type:'inRange',dateFrom:'2026-10-01 00:00:00',dateTo:'2026-10-18 00:00:00'}).displayValue)
      .toBe('> 01/10/2026 ET < 18/10/2026');
    expect(tag('at',{filterType:'date',type:'greaterThanOrEqual',dateFrom:'2026-10-18 00:30:12.345'}).displayValue)
      .toBe('≥ 18/10/2026 00:30:12.345');
  });

  it('preserves all AND conditions, including missing child family metadata',()=>{
    const model={filterType:'number',operator:'AND',conditions:[{type:'greaterThan',filter:0},{type:'lessThan',filter:160}]};
    const result=tag('amount',model);
    expect(result).toMatchObject({filterType:'compound',operator:'AND',value:'(> 0 ET < 160)',displayValue:'(> 0 ET < 160)'});
    expect(result.gridModel).toBe(model);
  });

  it('preserves OR and grouping rather than flattening or dropping a condition',()=>{
    const model={filterType:'number',operator:'AND',conditions:[{type:'notEqual',filter:0},
      {operator:'OR',conditions:[{type:'lessThan',filter:10},{type:'greaterThan',filter:160}]}]};
    expect(tag('amount',model).displayValue).toBe('(≠ 0 ET (< 10 OU > 160))');
    expect(tag('customer',{filterType:'text',operator:'OR',conditions:[
      {type:'equals',filter:'A'},{type:'startsWith',filter:'B'}]}).displayValue).toBe('(= A OU commence par B)');
  });

  it('retains legacy condition1/condition2 models used by saved views',()=>{
    expect(tag('amount',{filterType:'number',operator:'OR',condition1:{type:'equals',filter:0},condition2:{type:'greaterThan',filter:160}}).displayValue)
      .toBe('(= 0 OU > 160)');
  });

  it('keeps boolean false, NULL and an empty selected-value set visible',()=>{
    expect(tag('active',{filterType:'set',values:['false']})).toMatchObject({value:['false'],displayValue:'∈ (Non)'});
    expect(tag('active',{filterType:'set',values:[null]}).displayValue).toBe('∈ (Vide)');
    expect(tag('active',{filterType:'set',values:[]}).displayValue).toBe('Aucune valeur sélectionnée');
  });

  it('shows an unsupported model as custom instead of silently losing the column condition',()=>{
    const result=tag('customer',{filterType:'custom',opaque:{some:'value'}});
    expect(result).toMatchObject({filterType:'custom',displayValue:'Filtre de colonne personnalisé'});
    expect(result.displayValue).not.toContain('opaque');
  });

  it('leaves the full original model, SQL and bound execution values unchanged',()=>{
    const model={amount:{filterType:'number',operator:'AND',conditions:[
      {filterType:'number',type:'greaterThan',filter:0},{filterType:'number',type:'lessThan',filter:160}]},
      customer:{filterType:'text',type:'notContains',filter:"O'Reilly_%"}};
    const before=JSON.stringify(model),execution=toSqlFilter(model,options.columnType);
    gridFilterTags(model,options);
    expect(JSON.stringify(model)).toBe(before);
    expect(toSqlFilter(model,options.columnType)).toEqual(execution);
    expect(execution.parameter).toEqual([0,160,"O'Reilly\\_\\%"]);
    expect(execution.sql).not.toContain("O'Reilly");
  });

  it('empty or cleared models produce no chips',()=>{
    expect(gridFilterTags(null,options)).toEqual([]);
    expect(gridFilterTags({customer:null},options)).toEqual([]);
    expect(gridFilterTags({},options)).toEqual([]);
  });
});
