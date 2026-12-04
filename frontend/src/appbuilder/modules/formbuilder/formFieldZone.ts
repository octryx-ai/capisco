import {validDisplayTimeZone} from '../../utils/dateFormat';
import type {FormFieldDefinition} from './types';

/** Display/input zone of an 'iso-utc' datetime field; '' = UTC wall clock (also for an invalid zone). */
export function fieldZone(field: FormFieldDefinition): string {
  const zone = field.datetimeValue === 'iso-utc' && typeof field.timeZone === 'string' ? field.timeZone.trim() : '';
  return zone && validDisplayTimeZone(zone) ? zone : '';
}
