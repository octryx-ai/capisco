import { DetailStyleEditor } from '../common/DetailStyleEditor';
import { FormatProfilesEditor } from '../common/FormatProfilesEditor';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { Palette, Check } from 'lucide-react';
import { DEFAULT_TOKENS, WORKBENCH_TOKENS, TOKEN_VARIABLES, isHexColor, normalizeHex, ThemeTokens, ThemeScalarKey } from '../../utils/theme';
import { TEXT_ON_TONE } from '../../utils/surface';
import type { TFunc } from '../../../utils/translateFunction';

const getBackendUrl = () => process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
const authHeaders = () => ({ headers: { Authorization: localStorage.getItem('auth_token') || '' } });

/**
 * The token names the user reads. A function of `t` rather than a module
 * constant: a constant is evaluated once at import and would keep whatever
 * language loaded first, so the list would not follow a language switch.
 */
const tokenFields = (t: TFunc): Array<{ key: ThemeScalarKey; label: string; type: 'color' | 'text' }> => [
  { key: 'primaryColor', label: t('theme.primaryColor', { defaultValue: 'Primary colour' }), type: 'color' },
  { key: 'pageBackground', label: t('theme.pageBackground', { defaultValue: 'Page background' }), type: 'color' },
  { key: 'surfaceColor', label: t('theme.surfaceColor', { defaultValue: 'Surfaces (cards)' }), type: 'color' },
  { key: 'textColor', label: t('theme.textColor', { defaultValue: 'Text colour' }), type: 'color' },
  { key: 'headingColor', label: t('theme.headingColor', { defaultValue: 'Headings' }), type: 'color' },
  { key: 'borderColor', label: t('theme.borderColor', { defaultValue: 'Border colour' }), type: 'color' },
  { key: 'borderRadius', label: t('theme.borderRadius', { defaultValue: 'Corner radius' }), type: 'text' },
  { key: 'fontFamily', label: t('theme.fontFamily', { defaultValue: 'Font family' }), type: 'text' },
  { key: 'chartPalette', label: t('theme.chartPalette', { defaultValue: 'Chart palette (colours, comma separated)' }), type: 'text' }
];

/**
 * Theme management (ADMIN): create themes, edit tokens, activate.
 * The active theme takes effect immediately on canvas and viewer (CSS variables).
 */
export const ThemeSection: React.FC<{ scoped?: boolean; onSelect?: (id: string) => void }> = ({ scoped = false, onSelect }) => {
  const { t } = useTranslation();
  const TOKEN_FIELDS = useMemo(
    () => [
      ...tokenFields(t),
      ...Object.keys(TOKEN_VARIABLES)
        .filter(
          key => !['headerBackground', 'headerText', 'sidebarBackground', 'sidebarText', 'shellBorder', 'navigationSurface', 'navigationHover'].includes(key)
        )
        .filter(key => !tokenFields(t).some(f => f.key === key))
        .map(key => ({
          key: key as ThemeScalarKey,
          label: t(`theme.tokens.${key}`, { defaultValue: key }),
          type: ['referenceRadius', 'referenceIconSize', 'referenceFillStrength', 'referenceBorderStrength'].includes(key)
            ? ('text' as const)
            : ('color' as const)
        }))
    ],
    [t]
  );
  const [themes, setThemes] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [tokens, setTokens] = useState<ThemeTokens>({ ...DEFAULT_TOKENS });
  // Instead of window.alert: the message sits in the panel. The built-in
  // alert() is suppressed in embedded views - the user then sees nothing.
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    try {
      const resp = await axios.get(`${getBackendUrl()}/api/appbuilder/themes`, authHeaders());
      setThemes(Array.isArray(resp.data) ? resp.data : []);
    } catch (e) {
      /* no permission or similar */
    }
  };

  useEffect(() => {
    load();
  }, []);

  const notifyChanged = () => document.dispatchEvent(new CustomEvent('appbuilder-theme-changed'));

  const startEdit = (theme: any | null) => {
    if (theme) {
      let parsed: ThemeTokens = {};
      try {
        parsed = JSON.parse(theme.tokens || '{}');
      } catch (e) {
        /* empty */
      }
      setTokens({ ...(scoped ? WORKBENCH_TOKENS : DEFAULT_TOKENS), ...parsed });
      setEditing(theme);
    } else {
      setTokens({ ...(scoped ? WORKBENCH_TOKENS : DEFAULT_TOKENS) });
      setEditing({ name: '', active: !scoped && themes.length === 0 });
    }
  };

  const save = async () => {
    setMessage(null);
    if (!editing?.name) {
      setMessage(t('theme.nameRequired', { defaultValue: 'Please give the theme a name.' }));
      return;
    }
    if (TOKEN_FIELDS.some(f => f.type === 'color' && tokens[f.key] && !isHexColor(tokens[f.key]))) {
      setMessage(t('theme.invalidHex'));
      return;
    }
    for (const profile of Object.values(tokens.formatProfiles || {})) {
      let invalid = false;
      try {
        if (profile.numberLocale) Intl.getCanonicalLocales(profile.numberLocale);
      } catch {
        invalid = true;
      }
      if (invalid || (profile.decimals !== undefined && (!Number.isInteger(profile.decimals) || profile.decimals < 0 || profile.decimals > 8))) {
        setMessage(t('profiles.invalid', { defaultValue: 'Check the number locale and decimal places before saving.' }));
        return;
      }
    }
    const payload = { name: editing.name, active: scoped ? Boolean(editing.id && editing.active) : Boolean(editing.active), tokens: JSON.stringify(tokens) };
    try {
      if (editing.id) {
        await axios.put(`${getBackendUrl()}/api/appbuilder/themes/${editing.id}`, payload, authHeaders());
      } else {
        const response = await axios.post(`${getBackendUrl()}/api/appbuilder/themes`, payload, authHeaders());
        if (scoped && response.data?.id) onSelect?.(String(response.data.id));
      }
      setEditing(null);
      await load();
      notifyChanged();
    } catch (e: any) {
      setMessage(e?.response?.data?.error || t('theme.saveFailed', { defaultValue: 'Saving failed (ADMIN required).' }));
    }
  };

  const activate = async (theme: any) => {
    try {
      await axios.put(`${getBackendUrl()}/api/appbuilder/themes/${theme.id}`, { name: theme.name, tokens: theme.tokens, active: true }, authHeaders());
      await load();
      notifyChanged();
    } catch (e) {
      /* ignored */
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '5px 8px',
    fontSize: '12px',
    border: '1px solid var(--apb-border, #e8e9ec)',
    borderRadius: 'var(--apb-radius-sm)'
  };

  return (
    <div style={{ marginTop: '16px', borderTop: '1px solid var(--apb-border, #e8e9ec)', paddingTop: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
          <Palette size={14} /> {t('theme.title', { defaultValue: 'Theme' })}
        </div>
        <button
          onClick={() => startEdit(null)}
          style={{
            color: 'var(--apb-text, #4a5058)',
            padding: '3px 8px',
            fontSize: '11px',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            background: 'var(--apb-surface, #ffffff)',
            cursor: 'pointer'
          }}
        >
          {t('theme.new', { defaultValue: '+ New' })}
        </button>
      </div>

      {message && (
        <div
          style={{
            marginBottom: '8px',
            padding: '6px 8px',
            fontSize: '11px',
            borderRadius: 'var(--apb-radius-sm)',
            background: '#fdf3f3',
            border: '1px solid #fecaca',
            color: '#821f1f'
          }}
        >
          {message}
        </div>
      )}

      <p style={{ fontSize: 12 }}>{t(scoped ? 'theme.sharedScope' : 'theme.globalScope')}</p>
      {themes
        .filter(theme => !scoped || !theme.active)
        .map(theme => (
          <div
            key={theme.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 8px',
              border: '1px solid var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              marginBottom: '4px'
            }}
          >
            <span style={{ flex: 1, fontSize: '12px', color: 'var(--apb-heading, #16181d)' }}>
              {theme.name} {theme.active && <Check size={11} style={{ color: '#1c7a52', display: 'inline' }} />}
            </span>
            {!scoped && !theme.active && (
              <button
                onClick={() => activate(theme)}
                style={{
                  padding: '2px 8px',
                  fontSize: '11px',
                  border: 'none',
                  borderRadius: 'var(--apb-radius-sm)',
                  background: '#1c7a52',
                  color: 'white',
                  cursor: 'pointer'
                }}
              >
                {t('builder.activate', { defaultValue: 'Activate' })}
              </button>
            )}
            <button
              onClick={() => startEdit(theme)}
              style={{
                color: 'var(--apb-text, #4a5058)',
                padding: '2px 8px',
                fontSize: '11px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'var(--apb-surface, #ffffff)',
                cursor: 'pointer'
              }}
            >
              {t('props.common.edit', { defaultValue: 'Edit' })}
            </button>
          </div>
        ))}

      {editing && (
        <div
          style={{
            marginTop: '8px',
            padding: '10px',
            border: '1px solid #c7d2fe',
            borderRadius: 'var(--apb-radius)',
            backgroundColor: '#eef3fb',
            color: TEXT_ON_TONE
          }}
        >
          <input
            type="text"
            placeholder={t('theme.namePlaceholder', { defaultValue: 'Theme name' })}
            value={editing.name}
            onChange={e => setEditing({ ...editing, name: e.target.value })}
            style={{ ...inputStyle, marginBottom: '8px' }}
          />
          <DetailStyleEditor value={tokens.detailTableStyle || {}} onChange={detailTableStyle => setTokens({ ...tokens, detailTableStyle })} />
          <FormatProfilesEditor value={tokens.formatProfiles || {}} onChange={formatProfiles => setTokens({ ...tokens, formatProfiles })} />
          {TOKEN_FIELDS.map(field => (
            <div key={field.key} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <span style={{ fontSize: '11px', color: 'var(--apb-text, #4a5058)', width: '110px' }}>{field.label}</span>
              <input
                type={field.type}
                value={field.type === 'color' ? normalizeHex(isHexColor(tokens[field.key]) ? tokens[field.key]! : '#ffffff') : String(tokens[field.key] ?? '')}
                onChange={e => setTokens({ ...tokens, [field.key]: e.target.value })}
                style={
                  field.type === 'color'
                    ? { width: '40px', height: '24px', border: '1px solid #d1d5db', borderRadius: 'var(--apb-radius-sm)', padding: 0 }
                    : { ...inputStyle, flex: 1 }
                }
              />
              {field.type === 'color' && (
                <input
                  aria-label={`${field.label} Hex`}
                  value={tokens[field.key] || ''}
                  onChange={e => setTokens({ ...tokens, [field.key]: e.target.value })}
                  aria-invalid={Boolean(tokens[field.key] && !isHexColor(tokens[field.key]))}
                  style={{ ...inputStyle, flex: 1 }}
                />
              )}
              <button
                type="button"
                title={t('theme.reset')}
                onClick={() => setTokens({ ...tokens, [field.key]: (scoped ? WORKBENCH_TOKENS : DEFAULT_TOKENS)[field.key] || '' })}
              >
                ↺
              </button>
            </div>
          ))}
          {!scoped && (
            <label style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', display: 'flex', alignItems: 'center', gap: '6px', margin: '8px 0' }}>
              <input type="checkbox" checked={Boolean(editing.active)} onChange={e => setEditing({ ...editing, active: e.target.checked })} />
              {t('theme.active', { defaultValue: 'Active (applies to every page)' })}
            </label>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            <button
              onClick={() => setEditing(null)}
              style={{
                color: 'var(--apb-text, #4a5058)',
                padding: '4px 10px',
                fontSize: '12px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'var(--apb-surface, #ffffff)',
                cursor: 'pointer'
              }}
            >
              {t('props.common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button
              onClick={save}
              style={{
                padding: '4px 12px',
                fontSize: '12px',
                border: 'none',
                borderRadius: 'var(--apb-radius-sm)',
                background: '#2f5ba8',
                color: 'white',
                cursor: 'pointer'
              }}
            >
              {t('props.common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
