import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WORKSPACE_COLORS, normalizeHexColor } from '../../hooks/useWorkspaces';
import { radioKeys } from './radioKeys';

interface Props {
  value: string;
  onChange: (color: string) => void;
}

/** Palette quick picks plus a free colour: native colour input and a hex text field (#rgb or #rrggbb). */
const WorkspaceColorPicker: React.FC<Props> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const colorNames = [
    t('workspaces.colorIndigo', { defaultValue: 'Indigo' }), t('workspaces.colorTeal', { defaultValue: 'Teal' }),
    t('workspaces.colorSteel', { defaultValue: 'Steel blue' }), t('workspaces.colorOchre', { defaultValue: 'Ochre' }),
    t('workspaces.colorViolet', { defaultValue: 'Violet' }), t('workspaces.colorGreen', { defaultValue: 'Green' }),
    t('workspaces.colorSlate', { defaultValue: 'Slate' })
  ];
  const current = normalizeHexColor(value) ?? WORKSPACE_COLORS[0];
  const inPalette = (WORKSPACE_COLORS as readonly string[]).includes(current);
  const [text, setText] = useState(current);
  // Keep what is typed while it means the current colour, e.g. #4a9 for #44aa99.
  useEffect(() => setText((typed) => (normalizeHexColor(typed) === current ? typed : current)), [current]);
  const textValid = normalizeHexColor(text) !== null;

  const typeHex = (raw: string) => {
    setText(raw);
    const color = normalizeHexColor(raw);
    if (color) onChange(color);
  };

  const label = t('workspaces.color', { defaultValue: 'Colour' });
  return (
    <>
      <h2>{label}</h2>
      <div className="wsa-colors" role="radiogroup" aria-label={label}
        onKeyDown={radioKeys(WORKSPACE_COLORS, current as typeof WORKSPACE_COLORS[number], onChange)}>
        {WORKSPACE_COLORS.map((color, index) => (
          <button key={color} type="button" role="radio" className="wsa-color" style={{ background: color }} aria-checked={current === color}
            tabIndex={current === color || (!inPalette && index === 0) ? 0 : -1}
            aria-label={colorNames[index] ?? t('workspaces.colorN', { defaultValue: 'Colour {{n}}', n: index + 1 })}
            title={colorNames[index]}
            onClick={() => onChange(color)} />
        ))}
      </div>
      <div className="wsa-custom-color">
        <input type="color" className="wsa-color-input" value={current} onChange={(e) => onChange(normalizeHexColor(e.target.value) ?? current)}
          aria-label={t('workspaces.colorCustom', { defaultValue: 'Any colour' })} />
        <label className="wsa-field" htmlFor="wsa-color-hex">{t('workspaces.colorHex', { defaultValue: 'Hex colour' })}
          <input id="wsa-color-hex" className="wsa-input is-mono" value={text} maxLength={7} spellCheck={false}
            aria-invalid={!textValid} aria-describedby={textValid ? undefined : 'wsa-color-hex-error'}
            onChange={(e) => typeHex(e.target.value)} onBlur={() => setText(current)} />
        </label>
        {!textValid && <small id="wsa-color-hex-error" className="wsa-color-error" role="alert">
          {t('workspaces.colorHexInvalid', { defaultValue: 'Enter #rgb or #rrggbb, e.g. #4a9 or #43539c.' })}
        </small>}
      </div>
    </>
  );
};

export default WorkspaceColorPicker;
