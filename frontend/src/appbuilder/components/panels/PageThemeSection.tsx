import React, { useMemo, useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { Palette } from 'lucide-react';
import { ThemeSection } from './ThemeSection';
import { ColorField, PropField, PropSection } from '../props';
import { contrastRatio } from '../../utils/contrast';
import {
  DEFAULT_TOKENS,
  WORKBENCH_TOKENS,
  TOKEN_VARIABLES,
  ThemeScalarKey,
  parseThemeOverrides,
  resolveThemeTokens,
  useActiveTheme,
  useSelectedTheme,
  isHexColor,
  normalizeHex
} from '../../utils/theme';

export const PageThemeSection: React.FC<{ settings: Record<string, string>; onUpdate: (settings: Record<string, string>) => void }> = ({
  settings,
  onUpdate
}) => {
  const { t } = useTranslation();
  const [themes, setThemes] = useState<any[]>([]);
  useEffect(() => {
    let active = true;
    const load = () =>
      axios
        .get(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081'}/api/appbuilder/themes`, {
          headers: { Authorization: localStorage.getItem('auth_token') || '' }
        })
        .then(response => {
          if (active) setThemes(Array.isArray(response.data) ? response.data : []);
        })
        .catch(() => {});
    load();
    document.addEventListener('appbuilder-theme-changed', load);
    return () => {
      active = false;
      document.removeEventListener('appbuilder-theme-changed', load);
    };
  }, []);
  const active = useActiveTheme();
  const shared = useSelectedTheme(settings.themeId);
  const overrides = parseThemeOverrides(settings.themeTokens);
  const base = resolveThemeTokens(settings.presentationPreset, active, shared);
  const defaults = settings.presentationPreset === 'workbench' ? WORKBENCH_TOKENS : DEFAULT_TOKENS;
  const groups = useMemo(
    () =>
      [
        ['base', ['primaryColor', 'pageBackground', 'surfaceColor', 'surfaceSunken', 'textColor', 'headingColor', 'mutedColor', 'borderColor']],
        [
          'records',
          [
            'timelineColor',
            'plannedColor',
            'concernBackground',
            'concernText',
            'concernBorder',
            'supportBackground',
            'supportText',
            'supportBorder',
            'noticeBackground',
            'noticeText',
            'noticeBorder',
            'badgeBackground',
            'badgeText',
            'blueBackground',
            'blueText',
            'tealBackground',
            'tealText',
            'amberBackground',
            'amberText'
          ]
        ],
        ['map', ['mapBackground', 'mapLand', 'mapStroke', 'mapLabel', 'country1', 'country2', 'country3', 'country4', 'country5']]
      ] as Array<[string, Array<ThemeScalarKey>]>,
    []
  );
  const update = (key: ThemeScalarKey, value: string) => onUpdate({ ...settings, themeTokens: JSON.stringify({ ...overrides, [key]: value }) });
  const reset = (key: ThemeScalarKey) => {
    const next = { ...overrides };
    delete next[key];
    onUpdate({ ...settings, themeTokens: JSON.stringify(next) });
  };
  const pairs: Partial<Record<ThemeScalarKey, ThemeScalarKey>> = {
    primaryColor: 'surfaceColor',
    timelineColor: 'surfaceColor',
    headerText: 'headerBackground',
    sidebarText: 'sidebarBackground',
    textColor: 'surfaceColor',
    headingColor: 'surfaceColor',
    mutedColor: 'surfaceColor',
    concernText: 'concernBackground',
    supportText: 'supportBackground',
    noticeText: 'noticeBackground',
    badgeText: 'badgeBackground',
    blueText: 'blueBackground',
    tealText: 'tealBackground',
    amberText: 'amberBackground'
  };
  const visibleGroups = groups
    .map(
      ([group, keys]) =>
        [group, keys.filter(key => key in TOKEN_VARIABLES && (settings.presentationPreset === 'workbench' || group === 'base'))] as [string, ThemeScalarKey[]]
    )
    .filter(([, keys]) => keys.length > 0);
  const overrideCount = Object.keys(overrides).length;
  const sharedName = themes.find(theme => String(theme.id) === settings.themeId)?.name || settings.themeId;
  const summary =
    [sharedName, overrideCount ? t('props.settings.summaryOverrides', { defaultValue: '{{count}} own colours', count: overrideCount }) : '']
      .filter(Boolean)
      .join(' · ') || t('widget.default', { defaultValue: 'Default' });

  return (
    <PropSection id="settings.theme" icon={<Palette />} title={t('theme.pageTitle')} summary={summary}>
      <p className="apb-prop-note">{t('theme.pageScope')}</p>
      <PropField label={t('theme.sharedId')} hint={t('theme.sharedScope')}>
        <select value={settings.themeId || ''} onChange={e => onUpdate({ ...settings, themeId: e.target.value })}>
          <option value="">{t('theme.noShared')}</option>
          {themes.map(theme => (
            <option key={theme.id} value={String(theme.id)}>
              {theme.name}
            </option>
          ))}
          {settings.themeId && !themes.some(theme => String(theme.id) === settings.themeId) && <option value={settings.themeId}>{settings.themeId}</option>}
        </select>
      </PropField>
      {visibleGroups.map(([group, keys]) => (
        <PropSection
          key={group}
          id={`settings.theme.${group}`}
          variant="nested"
          defaultOpen={group === 'base'}
          title={t(`theme.groups.${group}`)}
          summary={t('props.settings.summaryOverrides', { defaultValue: '{{count}} own colours', count: keys.filter(key => key in overrides).length })}
        >
          {keys.map(key => {
            const value = overrides[key] ?? base[key] ?? defaults[key] ?? '#ffffff';
            const valid = isHexColor(value);
            const bg = pairs[key];
            const ratio = bg ? contrastRatio(valid ? value : undefined, overrides[bg] || base[bg]) : null;
            return (
              <div key={key}>
                <ColorField
                  label={t(`theme.tokens.${key}`)}
                  value={value}
                  fallback={normalizeHex(valid ? value : '#ffffff')}
                  resettable={key in overrides}
                  onChange={next => (next === '' ? reset(key) : update(key, next))}
                  hint={
                    ratio !== null
                      ? `${t('theme.contrast', { ratio: ratio.toFixed(2) })} ${ratio < 4.5 ? t('theme.contrastFallback') : t('theme.contrastPass')}`
                      : undefined
                  }
                />
                {!valid && (
                  <p role="alert" className="apb-prop-field__error">
                    {t('theme.invalidHex')}
                  </p>
                )}
              </div>
            );
          })}
        </PropSection>
      ))}
      <button type="button" className="apb-prop-button" disabled={overrideCount === 0} onClick={() => onUpdate({ ...settings, themeTokens: '{}' })}>
        {t('theme.resetAll')}
      </button>
      <PropSection id="settings.theme.manage" variant="nested" title={t('theme.manageShared')}>
        <div data-props-legacy className="apb-props-legacy">
          <ThemeSection scoped onSelect={themeId => onUpdate({ ...settings, themeId })} />
        </div>
      </PropSection>
    </PropSection>
  );
};
