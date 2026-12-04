import React from 'react';
import {Input} from './Field';

export type DateTimeInputMode = 'date' | 'datetime' | 'time' | 'month';
type DateTimeInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  mode?: DateTimeInputMode | string;
  invalid?: boolean;
};

const inputTypes: Record<string, string> = {date: 'date', datetime: 'datetime-local', time: 'time', month: 'month'};

/** Shared selection presentation only. Defaults, time zones and published state belong to callers. */
export function DateTimeInput({mode = 'date', ...props}: DateTimeInputProps) {
  return <Input {...props} type={inputTypes[mode] || 'date'}/>;
}
