import React, { useEffect, useState } from 'react';
import MappingListService, { MappingListDto, setAuthContext } from '../../services/MappingListService';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { PropField } from '../props/PropField';

/**
 * Picks a mapping list in a property panel, drawn as a PropField.
 * If the list overview fails to load it falls back to a text field, so an already set id never disappears.
 */
interface Props {
  value: string;
  onChange: (mappingListId: string) => void;
  label: string;
  /** Text of the empty choice - it means something different per tile. */
  noneText: string;
  hint?: string;
  /** Only for hosts outside the properties panel, whose controls are not styled by props.css. */
  fieldStyle?: React.CSSProperties;
  /** @deprecated the label and hint follow the panel look; kept so older callers compile. */
  labelStyle?: React.CSSProperties;
  /** @deprecated see labelStyle. */
  hintStyle?: React.CSSProperties;
}

export const MappingListPicker: React.FC<Props> = ({ value, onChange, label, noneText, hint, fieldStyle }) => {
  // Only the names are needed, so the overview and not each list on its own.
  const [lists, setLists] = useState<MappingListDto[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAuthContext(() => getBackendUrl(), () => getAuthHeaders());
    let current = true;
    MappingListService.getAllMappingLists()
      .then(all => { if (current) setLists(all || []); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, []);

  return (
    <PropField label={label} hint={hint}>
      {lists.length > 0 && !failed ? (
        <select value={value} onChange={(e) => onChange(e.target.value)} style={fieldStyle}>
          <option value="">{noneText}</option>
          {lists.map(l => <option key={l.id} value={String(l.id)}>{l.name}</option>)}
          {value && !lists.some(l => String(l.id) === value) && <option value={value}>{value}</option>}
        </select>
      ) : (
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} style={fieldStyle} />
      )}
    </PropField>
  );
};
