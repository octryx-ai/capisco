import { useEffect, useState } from 'react';

// Shown until the page has selected a real record: typical field names.
const SAMPLE_FIELDS = ['id_key', 'id_date', 'name', 'amount', 'status', 'url', 'country', 'email', 'phone'];

/**
 * The field names of the record the table shows - read from the selection
 * variable (window[listenTo]) once a row is selected, sample names before.
 * Checked every two seconds while the editor is open, as before.
 */
export function useRecordFieldNames(listenTo: string): string[] {
  const [names, setNames] = useState<string[]>(SAMPLE_FIELDS);
  useEffect(() => {
    setNames(SAMPLE_FIELDS);
    const check = () => {
      const data = (window as any)[listenTo];
      if (data && typeof data === 'object') {
        const keys = Object.keys(data);
        if (keys.length > 0) setNames(current => (current.join('\u0000') === keys.join('\u0000') ? current : keys));
      }
    };
    const interval = setInterval(check, 2000);
    return () => clearInterval(interval);
  }, [listenTo]);
  return names;
}
