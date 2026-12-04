export const isOn = (value: unknown, fallback: boolean) =>
  value === undefined || value === null || value === '' ? fallback : value === true || String(value) === 'true' || String(value) === 'on';
