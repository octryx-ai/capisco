import {translate} from '../../../utils/translate';

/** Translate structured query outcomes only; never infer a cause from PostgreSQL message text. */
export function queryInterruptionMessage(kind: unknown, sqlState: unknown, language = 'en'): string | null {
 const lng={lng:language};
 if(kind==='QUERY_TIMEOUT' || kind==='TIMEOUT')
  return translate('aggrid.queryTimeout','The query reached its time limit. Choose a smaller time window or reload.',lng);
 if(kind==='QUERY_CANCELLED' || kind==='CANCELLED' || sqlState==='57014')
  return translate('aggrid.queryCancelled','The query was stopped. Reload if needed.',lng);
 return null;
}
