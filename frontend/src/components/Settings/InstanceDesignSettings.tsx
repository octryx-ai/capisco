import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  INSTANCE_DEFAULTS,
  INSTANCE_KEYS,
  InstanceKey,
  ColorMode,
  darkKey,
  instanceDesignApi,
  designHeaders,
  instanceDesignStyle,
  resolveInstanceDesign
} from '../Layout/instanceDesign';
import { isHexColor, normalizeHex } from '../../appbuilder/utils/theme';
import { contrastRatio } from '../../appbuilder/utils/contrast';
import './InstanceDesignSettings.css';

/*
 * Instance design: the installation's colours for light and dark mode, with dark values derived from the light palette
 * until overridden ("Derive again" drops the override). Unreadable text colours are replaced, so no saved combination
 * makes the shell illegible.
 */

// The page and card surfaces of each mode, only to draw the preview of the
// mode the admin is NOT currently looking at. They mirror index.css.
const PREVIEW_SURFACES: Record<ColorMode, { page: string; card: string; ink: string; muted: string; line: string }> = {
  light: { page: '#f5f6f8', card: '#ffffff', ink: '#16181d', muted: '#5b6370', line: '#dce1e7' },
  dark: { page: '#0e1116', card: '#161b22', ink: '#e6edf3', muted: '#8b949e', line: '#2b313a' }
};

const LABELS: Record<InstanceKey, string> = {
  headerBackground: 'Header background',
  headerText: 'Header text',
  sidebarBackground: 'Navigation background',
  sidebarText: 'Navigation text',
  shellBorder: 'Frame lines',
  navigationSurface: 'Active navigation item',
  navigationHover: 'Navigation hover',
  accent: 'Accent (buttons, links, selection)'
};

const Preview: React.FC<{ values: Record<string, unknown>; mode: ColorMode; label: string }> = ({ values, mode, label }) => {
  const { t } = useTranslation();
  const surface = PREVIEW_SURFACES[mode];
  const resolved = resolveInstanceDesign(values, mode);
  return (
    <figure className="ids-preview" style={{ margin: 0 }}>
      <figcaption>{label}</figcaption>
      <div className="ids-mock" style={instanceDesignStyle(resolved, mode)}>
        <div className="ids-mock-top">
          Capisco<span>{mode === 'dark' ? t('instanceDesign.dark', { defaultValue: 'Dark' }) : t('instanceDesign.light', { defaultValue: 'Light' })}</span>
        </div>
        <div className="ids-mock-rail">
          <div className="is-active">{t('instanceDesign.activeItem', { defaultValue: 'Active item' })}</div>
          <div className="is-hover">{t('instanceDesign.hoverItem', { defaultValue: 'Hovered item' })}</div>
          <div>{t('instanceDesign.item', { defaultValue: 'Item' })}</div>
        </div>
        <div className="ids-mock-page" style={{ background: surface.page, color: surface.ink }}>
          <div className="ids-mock-card" style={{ background: surface.card, color: surface.ink, border: `1px solid ${surface.line}` }}>
            {t('instanceDesign.sampleCard', { defaultValue: 'Workflow “Order intake” is active.' })}
            <div style={{ color: surface.muted, marginTop: 4 }}>{t('instanceDesign.sampleMeta', { defaultValue: 'v14 · since 09:12 UTC' })}</div>
          </div>
          <div
            className="ids-mock-btn"
            style={{ background: resolved.accent, color: (contrastRatio('#ffffff', resolved.accent) || 0) >= 4.5 ? '#ffffff' : '#0b0b0b' }}
          >
            {t('instanceDesign.sampleButton', { defaultValue: 'Publish' })}
          </div>
        </div>
      </div>
    </figure>
  );
};

const ColorInput: React.FC<{ id: string; label: string; value: string; placeholder?: string; onChange: (v: string) => void }> = ({
  id,
  label,
  value,
  placeholder,
  onChange
}) => {
  const valid = value === '' || isHexColor(value);
  const shown = isHexColor(value) ? normalizeHex(value) : placeholder && isHexColor(placeholder) ? normalizeHex(placeholder) : '#000000';
  return (
    <div className="ids-color">
      <input type="color" id={`${id}-picker`} aria-label={`${label} – picker`} value={shown} onChange={e => onChange(e.target.value)} />
      <input
        type="text"
        id={id}
        aria-label={`${label} – hex`}
        value={value}
        placeholder={placeholder}
        aria-invalid={!valid}
        onChange={e => onChange(e.target.value.trim())}
        spellCheck={false}
      />
    </div>
  );
};

const InstanceDesignSettings: React.FC = () => {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, unknown>>({ ...INSTANCE_DEFAULTS });
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    axios
      .get(instanceDesignApi(), designHeaders())
      .then(response => {
        if (active) {
          setValues({ ...INSTANCE_DEFAULTS, ...response.data.tokens });
          setRevision(response.data.revision);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setMessage(t('instanceDesign.loadFailed', { defaultValue: 'The instance design could not be loaded.' }));
      });
    return () => {
      active = false;
      document.dispatchEvent(new Event('instance-design-changed'));
    };
  }, [t]);
  useEffect(() => {
    if (preview) document.dispatchEvent(new CustomEvent('instance-design-preview', { detail: values }));
  }, [preview, values]);

  const derivedDark = useMemo(
    () => resolveInstanceDesign({ ...values, ...Object.fromEntries(INSTANCE_KEYS.map(k => [darkKey(k), undefined])) }, 'dark'),
    [values]
  );
  const lightValid = INSTANCE_KEYS.every(key => isHexColor(values[key]));
  const darkValid = INSTANCE_KEYS.every(key => {
    const v = values[darkKey(key)];
    return v === undefined || v === '' || isHexColor(v);
  });
  const valid = lightValid && darkValid;

  const set = (key: string, value: string) => setValues(current => ({ ...current, [key]: value }));
  const clearDark = (key: InstanceKey) => setValues(current => ({ ...current, [darkKey(key)]: '' }));

  const save = async () => {
    if (!valid) return;
    const tokens: Record<string, string | null> = {};
    for (const key of INSTANCE_KEYS) {
      tokens[key] = String(values[key]);
      const dark = values[darkKey(key)];
      tokens[darkKey(key)] = isHexColor(dark) ? String(dark) : '';
    }
    try {
      const response = await axios.put(instanceDesignApi(), { tokens, revision }, designHeaders());
      setRevision(response.data.revision);
      setValues({ ...INSTANCE_DEFAULTS, ...response.data.tokens });
      setMessage(t('instanceDesign.saved', { defaultValue: 'Saved. Every user sees the new colours on their next page load.' }));
      setPreview(false);
      document.dispatchEvent(new Event('instance-design-changed'));
    } catch (error: any) {
      setMessage(
        error.response?.status === 409
          ? t('instanceDesign.stale', { defaultValue: 'Someone else saved in the meantime. Reload the page and apply your change again.' })
          : t('instanceDesign.saveFailed', { defaultValue: 'Saving failed.' })
      );
    }
  };

  const contrastNote = (mode: ColorMode) => {
    const resolved = resolveInstanceDesign(values, mode);
    return (['header', 'sidebar'] as const).map(area => {
      const stored = mode === 'light' ? values[`${area}Text`] : values[`${area}TextDark`] || derivedDark[`${area}Text`];
      const ratio = contrastRatio(String(stored), resolved[`${area}Background`]);
      return ratio !== null && ratio < 4.5 ? (
        <span key={area} className="ids-error">
          {t('instanceDesign.contrastFixed', {
            defaultValue: '{{area}} text reaches only {{ratio}}:1 – a readable colour is used instead.',
            area:
              area === 'header'
                ? t('instanceDesign.areaHeader', { defaultValue: 'Header' })
                : t('instanceDesign.areaNavigation', { defaultValue: 'Navigation' }),
            ratio: ratio.toFixed(1)
          })}
        </span>
      ) : null;
    });
  };

  return (
    <section className="ids">
      <h1>{t('instanceDesign.title', { defaultValue: 'Instance design' })}</h1>
      <p className="ids-lead">
        {t('instanceDesign.scopeModes', {
          defaultValue:
            'Colours of this installation for the frame (header and navigation) and the accent. Set the light colours; the dark ones are derived automatically. Override a dark colour only where the derived one does not fit.'
        })}
      </p>
      {message && (
        <p className="ids-status" role="status">
          {message}
        </p>
      )}

      <div className="ids-previews">
        <Preview values={values} mode="light" label={t('instanceDesign.previewLight', { defaultValue: 'Light mode' })} />
        <Preview values={values} mode="dark" label={t('instanceDesign.previewDark', { defaultValue: 'Dark mode' })} />
      </div>

      <div className="ids-panel" style={{ overflowX: 'auto' }}>
        <table className="ids-table">
          <thead>
            <tr>
              <th scope="col">{t('instanceDesign.colour', { defaultValue: 'Colour' })}</th>
              <th scope="col">{t('instanceDesign.light', { defaultValue: 'Light' })}</th>
              <th scope="col">{t('instanceDesign.dark', { defaultValue: 'Dark' })}</th>
            </tr>
          </thead>
          <tbody>
            {INSTANCE_KEYS.map(key => {
              const label = t(`theme.tokens.${key}`, { defaultValue: LABELS[key] });
              const dark = String(values[darkKey(key)] ?? '');
              const overridden = isHexColor(dark);
              return (
                <tr key={key}>
                  <td className="ids-name">{label}</td>
                  <td>
                    <ColorInput
                      id={`ids-${key}`}
                      label={`${label} (${t('instanceDesign.light', { defaultValue: 'Light' })})`}
                      value={String(values[key] ?? '')}
                      onChange={v => set(key, v)}
                    />
                    {!isHexColor(values[key]) && (
                      <span className="ids-error" role="alert">
                        {t('theme.invalidHex', { defaultValue: 'Enter a colour as #rrggbb.' })}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="ids-color" style={{ flexWrap: 'wrap' }}>
                      <ColorInput
                        id={`ids-${key}-dark`}
                        label={`${label} (${t('instanceDesign.dark', { defaultValue: 'Dark' })})`}
                        value={dark}
                        placeholder={derivedDark[key]}
                        onChange={v => set(darkKey(key), v)}
                      />
                      {overridden ? (
                        <button type="button" className="ids-link" onClick={() => clearDark(key)}>
                          {t('instanceDesign.deriveAgain', { defaultValue: 'Derive again' })}
                        </button>
                      ) : (
                        <span className="ids-chip">{t('instanceDesign.derived', { defaultValue: 'derived' })}</span>
                      )}
                    </div>
                    {dark !== '' && !overridden && (
                      <span className="ids-error" role="alert">
                        {t('theme.invalidHex', { defaultValue: 'Enter a colour as #rrggbb.' })}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {contrastNote('light')}
      {contrastNote('dark')}

      <div className="ids-actions">
        <label htmlFor="ids-preview-toggle">
          <input
            id="ids-preview-toggle"
            type="checkbox"
            checked={preview}
            onChange={e => {
              setPreview(e.target.checked);
              if (!e.target.checked) document.dispatchEvent(new Event('instance-design-changed'));
            }}
          />
          {t('instanceDesign.preview', { defaultValue: 'Preview in this window before saving' })}
        </label>
        <button
          type="button"
          className="ids-btn"
          disabled={!loaded}
          onClick={() => setValues(current => ({ ...current, ...INSTANCE_DEFAULTS, ...Object.fromEntries(INSTANCE_KEYS.map(k => [darkKey(k), ''])) }))}
        >
          {t('theme.resetAll', { defaultValue: 'Reset all' })}
        </button>
        <button type="button" className="ids-btn is-primary" disabled={!loaded || !valid} onClick={save}>
          {t('props.common.save', { defaultValue: 'Save' })}
        </button>
      </div>
    </section>
  );
};

export default InstanceDesignSettings;
