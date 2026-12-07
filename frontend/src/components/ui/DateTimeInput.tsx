import React from 'react';

export type DateTimeInputMode = 'date' | 'datetime' | 'time' | 'month';
type DateTimeInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  mode?: DateTimeInputMode | string;
  invalid?: boolean;
};

const inputTypes: Record<string, string> = {date: 'date', datetime: 'datetime-local', time: 'time', month: 'month'};

/** Shared selection presentation only. Defaults, time zones and published state belong to callers. */
export function DateTimeInput({mode = 'date', ...props}: DateTimeInputProps) {
  const { className = '', invalid = false, ...rest } = props as DateTimeInputProps & { className?: string; invalid?: boolean };
  return <input {...rest} className={['input', invalid && 'input-invalid', className].filter(Boolean).join(' ')} type={inputTypes[mode] || 'date'}/>;
}
