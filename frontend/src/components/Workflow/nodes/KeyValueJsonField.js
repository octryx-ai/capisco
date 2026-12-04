import React, { useEffect, useState } from 'react';
import { asText } from './keyValueModel';

/**
 * A field that holds an object (a DynamoDB key, an item). It lives outside the node so the field keeps its identity and the cursor stays put while typing.
 */
const KeyValueJsonField = ({ caption, value, onValueChange, placeholderText, errorText }) => {
  const [text, setText] = useState(asText(value));
  const [error, setError] = useState(null);
  useEffect(() => { setText(asText(value)); }, [value]);
  return (
    <div>
      <div className="font-medium mb-1">{caption}</div>
      <textarea
        className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950 font-mono text-[11px]"
        rows={2}
        value={text}
        placeholder={placeholderText}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const raw = text.trim();
          if (!raw) { setError(null); onValueChange(undefined); return; }
          try {
            onValueChange(JSON.parse(raw));
            setError(null);
          } catch (e) {
            // Not stored as text: the object would silently become a string and fail at runtime.
            setError(errorText);
          }
        }}
      />
      {error && <div className="text-[11px] text-red-600 dark:text-red-400">{error}</div>}
    </div>
  );
};

export default KeyValueJsonField;
