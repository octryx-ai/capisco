import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

export interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Colour the swatch shows while the value is empty or not a hex colour. */
  fallback?: string;
  placeholder?: string;
  hint?: React.ReactNode;
  /** Offer "reset" (empty value = theme/preset default). */
  resettable?: boolean;
}

const HEX = /^#(?:[0-9a-f]{6})$/i;
const SHORT_HEX = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;

/** The swatch needs #rrggbb; anything else (empty, var(...), rgb(...)) shows the fallback. */
export const swatchColour = (value: string, fallback = '#000000'): string => {
  const trimmed = (value || '').trim();
  if (HEX.test(trimmed)) return trimmed.toLowerCase();
  const short = trimmed.match(SHORT_HEX);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  return HEX.test(fallback) ? fallback : '#000000';
};

/**
 * A colour: swatch (native picker) plus the value as text, so hex codes can be
 * pasted and theme variables stay possible. The text field carries the label.
 */
export const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange, fallback, placeholder, hint, resettable }) => {
  const { t } = useTranslation();
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="apb-prop-field" data-prop-field>
      <div className="apb-prop-field__labelrow">
        <label htmlFor={id} className="apb-prop-field__label" data-prop-label>{label}</label>
        {resettable && value && (
          <button type="button" className="apb-prop-link" onClick={() => onChange('')}>
            {t('props.panel.reset', { defaultValue: 'Reset' })}
          </button>
        )}
      </div>
      <div className="apb-prop-color">
        <input type="color" className="apb-prop-color__swatch" value={swatchColour(value, fallback)}
          aria-label={t('props.panel.colourPicker', { defaultValue: '{{label}} - colour picker', label, interpolation: { escapeValue: false } })}
          onChange={event => onChange(event.target.value)} />
        <input id={id} type="text" value={value || ''} placeholder={placeholder || fallback} spellCheck={false}
          aria-describedby={hint ? hintId : undefined} onChange={event => onChange(event.target.value)} />
      </div>
      {hint && <p id={hintId} className="apb-prop-field__hint">{hint}</p>}
    </div>
  );
};
