import React, { Suspense, lazy, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppIcon, resolveIcon } from '../../utils/AppIcon';

// The catalogue (all Lucide + Font Awesome icons) is large: loaded on first use.
const IconPicker = lazy(() => import('../../modules/aggrid/properties/components/IconPicker'));

export interface IconFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: React.ReactNode;
}

/**
 * One way to choose an icon everywhere: the name as text (any name the
 * platform resolves - Lucide, react-icons, "fa-" classes - or a binding) with a
 * live preview, plus a searchable picker over the Lucide and Font Awesome sets.
 */
export const IconField: React.FC<IconFieldProps> = ({ label, value, onChange, placeholder, hint }) => {
  const { t } = useTranslation();
  const id = useId();
  const pickerId = `${id}-picker`,
    hintId = `${id}-hint`;
  const [open, setOpen] = useState(false);
  const name = (value || '').trim();
  const known = !name || resolveIcon(name).Component !== null || name.includes('{{') || name.includes('${');

  return (
    <div className="apb-prop-field" data-prop-field>
      <div className="apb-prop-field__labelrow">
        <label htmlFor={id} className="apb-prop-field__label" data-prop-label>
          {label}
        </label>
      </div>
      <div className="apb-prop-icon">
        <span className="apb-prop-icon__preview" aria-hidden="true">
          {name ? known ? <AppIcon icon={name} size={16} /> : '?' : null}
        </span>
        <input
          id={id}
          type="text"
          value={value || ''}
          placeholder={placeholder}
          spellCheck={false}
          aria-describedby={[hint ? hintId : '', !known ? `${id}-unknown` : ''].filter(Boolean).join(' ') || undefined}
          onChange={event => onChange(event.target.value)}
        />
        <button type="button" className="apb-prop-button" aria-expanded={open} aria-controls={pickerId} onClick={() => setOpen(current => !current)}>
          {t('props.panel.chooseIcon', { defaultValue: 'Choose' })}
        </button>
      </div>
      {!known && (
        <p id={`${id}-unknown`} className="apb-prop-field__hint">
          {t('props.panel.iconUnknown', { defaultValue: 'No icon with this name - nothing is shown.' })}
        </p>
      )}
      {hint && (
        <p id={hintId} className="apb-prop-field__hint">
          {hint}
        </p>
      )}
      {open && (
        <div id={pickerId} className="apb-prop-icon__picker">
          <Suspense fallback={<p className="apb-prop-field__hint">{t('props.panel.loading', { defaultValue: 'Loading…' })}</p>}>
            <IconPicker
              value={name}
              onChange={next => {
                onChange(next);
                setOpen(false);
              }}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
};
