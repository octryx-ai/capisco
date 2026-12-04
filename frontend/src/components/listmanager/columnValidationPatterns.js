// Ready-made validation patterns offered as templates in the column form.
export const COLUMN_VALIDATION_PATTERNS = [
  { label: 'Email', pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$', description: 'Email address format' },
  { label: 'Phone', pattern: '^[+]?[0-9\\s\\-\\(\\)]{10,15}$', description: 'Phone number format' },
  {
    label: 'IPv4 Address',
    pattern: '^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$',
    description: 'IPv4 address format (e.g., 192.168.1.1)'
  },
  {
    label: 'IPv6 Address',
    pattern: '^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::1$|^::$|^(?:[0-9a-fA-F]{1,4}:)*::(?:[0-9a-fA-F]{1,4}:)*[0-9a-fA-F]{1,4}$',
    description: 'IPv6 address format (full or compressed)'
  },
  { label: 'MAC Address', pattern: '^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$', description: 'MAC address format (XX:XX:XX:XX:XX:XX or XX-XX-XX-XX-XX-XX)' },
  { label: 'Alphanumeric', pattern: '^[A-Za-z0-9]+$', description: 'Only letters and numbers' },
  { label: 'Numbers Only', pattern: '^[0-9]+$', description: 'Only numeric characters' },
  { label: 'Letters Only', pattern: '^[A-Za-z]+$', description: 'Only alphabetic characters' },
  { label: 'IBAN', pattern: '^[A-Z]{2}[0-9]{2}[A-Z0-9]{4}[0-9]{7}([A-Z0-9]?){0,16}$', description: 'IBAN format' },
  {
    label: 'URL',
    pattern: '^https?:\\/\\/(www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b([-a-zA-Z0-9()@:%_\\+.~#?&//=]*)$',
    description: 'Website URL format'
  },
  { label: 'Postal Code (4-5 digits)', pattern: '^[0-9]{4,5}$', description: 'Numeric postal code with 4 or 5 digits' },
  { label: 'Postal Code (US ZIP)', pattern: '^[0-9]{5}(?:-[0-9]{4})?$', description: 'US ZIP code (12345 or 12345-6789)' },
  { label: 'Postal Code (UK)', pattern: '^[A-Za-z]{1,2}[0-9][A-Za-z0-9]? ?[0-9][A-Za-z]{2}$', description: 'UK postcode (e.g. SW1A 1AA)' },
  { label: 'Date (YYYY-MM-DD)', pattern: '^(19|20)\\d\\d-(0[1-9]|1[012])-(0[1-9]|[12][0-9]|3[01])$', description: 'ISO date in YYYY-MM-DD format' },
  { label: 'Date (DD.MM.YYYY)', pattern: '^(0[1-9]|[12][0-9]|3[01])\\.(0[1-9]|1[012])\\.(19|20)\\d\\d$', description: 'Date in DD.MM.YYYY format' },
  { label: 'Time (HH:MM)', pattern: '^([01]?[0-9]|2[0-3]):[0-5][0-9]$', description: 'Time in HH:MM format (24-hour)' }
];
