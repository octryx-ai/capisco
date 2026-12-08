import React from 'react';
import { useTranslation } from 'react-i18next';
import { Database, FileText, KeyRound, LayoutTemplate, Monitor, Settings } from 'lucide-react';
import { PageThemeSection } from './PageThemeSection';
import { PrimaryNavigationEditor } from './PrimaryNavigationEditor';
import { Dataset } from '../../types';
import { PageQueriesSection } from './PageQueriesSection';
import { resolveCanvasMaxWidth } from '../../constants/grid';
import { useAppBuilderStore } from '../../store';
import { IconField, PropField, PropRow, PropSection } from '../props';
import { displayText, translationHint } from '../props/displayText';
import { PropsFrame } from './properties/PropsFrame';
import { PropsHeader } from './properties/PropsHeader';
import { PagePrivacySection } from '../../../privacy/PagePrivacySection';
import { CrossFilterPageSection } from '../../crossfilter/CrossFilterPageSection';
import { PageFiltersSection } from '../../pagefilters/PageFiltersSection';

interface SettingsPanelProps {
  settings: Record<string, string>;
  datasets: Dataset[];
  onUpdateSettings: (updates: Record<string, string>) => void;
  onMinimize: () => void;
}

/**
 * Page settings in the frame of the properties panel: header, search, cards -
 * the page itself, its context, the canvas, presentation, theme, page queries.
 * Writes the same settings keys as before.
 */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({ settings, datasets, onUpdateSettings, onMinimize }) => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore(state => state.pageQueries);
  // Shows exactly what the canvas renders - the default is 100 % width.
  const canvasWidth = resolveCanvasMaxWidth(settings.canvasMaxWidth, settings.canvasMaxWidthType);
  const set = (key: string, value: string | undefined) => onUpdateSettings({ ...settings, [key]: value } as Record<string, string>);
  const access: Record<string, string> = {
    public: t('settings.public', { defaultValue: 'Public' }),
    authenticated: t('settings.signedInOnly', { defaultValue: 'Signed-in users only' }),
    admin: t('editor.adminsOnly', { defaultValue: 'Administrators only' })
  };
  const queryNames = Object.values(pageQueries || {}).map(query => query.name);
  const workbench = settings.presentationPreset === 'workbench';
  // A "t:" page title reads like the viewer shows it; the field keeps the key and explains it.
  const shownTitle = displayText(settings.title || 'Dashboard', t) || settings.title;
  const titleHint = translationHint(settings.title, t) || undefined;

  return (
    <PropsFrame
      className="settings-panel"
      header={
        <PropsHeader
          icon={<Settings size={16} />}
          name={t('editor.pageSettings', { defaultValue: 'Page settings' })}
          typeLabel={settings.title ? shownTitle : undefined}
          onMinimize={onMinimize}
        />
      }
    >
      <PropSection
        id="settings.page"
        defaultOpen
        icon={<FileText />}
        title={t('props.settings.sectionPage', { defaultValue: 'Page' })}
        summary={[shownTitle, access[settings.access || 'public']].join(' · ')}
      >
        <PropField label={t('editor.pageTitle', { defaultValue: 'Page title' })} hint={titleHint}>
          <input type="text" value={settings.title || ''} placeholder="Dashboard" onChange={event => set('title', event.target.value)} />
        </PropField>
        <PropField label={t('props.common.description', { defaultValue: 'Description' })}>
          <textarea
            rows={3}
            value={settings.description || ''}
            placeholder={t('settings.descriptionPlaceholder', { defaultValue: 'Main dashboard with a sales overview' })}
            onChange={event => set('description', event.target.value)}
          />
        </PropField>
        <PropField
          label={t('editor.accessPermission', { defaultValue: 'Access permission' })}
          hint={
            (settings.access || 'public') === 'public'
              ? t('settings.publicHint', {
                  defaultValue: 'Visible to all signed-in application users within their role and tenant permissions (not exposed anonymously).'
                })
              : undefined
          }
        >
          <select value={settings.access || 'public'} onChange={event => set('access', event.target.value)}>
            {Object.entries(access).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </PropField>
        <PropField id="sidebar-tab-title-template" label={t('editor.sidebarTabTitleTemplate')} hint={t('editor.sidebarTabTitleTemplateHelp')}>
          <input
            type="text"
            value={settings.sidebarTabTitleTemplate || ''}
            placeholder={'Record ${param.event_id}'}
            onChange={event => set('sidebarTabTitleTemplate', event.target.value)}
          />
        </PropField>
        <IconField
          label={t('workbench.sidebarTabIcon', { defaultValue: 'Opened page icon' })}
          value={settings.sidebarTabIcon || ''}
          onChange={next => set('sidebarTabIcon', next)}
        />
      </PropSection>

      <PropSection
        id="settings.context"
        icon={<KeyRound />}
        title={t('props.settings.sectionContext', { defaultValue: 'Required context' })}
        summary={settings.requiredPageParameters || t('props.panel.none', { defaultValue: 'None' })}
      >
        <PropField label={t('editor.requiredPageParameters')}>
          <input type="text" value={settings.requiredPageParameters || ''} onChange={event => set('requiredPageParameters', event.target.value)} />
        </PropField>
        <PropField label={t('editor.missingContextMessage')}>
          <textarea rows={3} value={settings.missingContextMessage || ''} onChange={event => set('missingContextMessage', event.target.value)} />
        </PropField>
      </PropSection>

      <PropSection
        id="settings.canvas"
        icon={<Monitor />}
        title={t('editor.canvasLayout', { defaultValue: 'Canvas layout' })}
        summary={[
          `${canvasWidth.value} ${canvasWidth.unit}`,
          (settings as any).canvasSurface === 'card' ? t('editor.canvasSurfaceCard', { defaultValue: 'One card around the content' }) : ''
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <PropRow>
          <PropField
            label={t('settings.maxCanvasWidth', { defaultValue: 'Maximum canvas width' })}
            hint={t('settings.maxCanvasWidthHint', {
              defaultValue: 'Default: 100% (the canvas uses the full width). A fixed px value caps the width and centres the content.'
            })}
          >
            <input type="number" min={0} value={canvasWidth.value} onChange={event => set('canvasMaxWidth', event.target.value)} />
          </PropField>
          <PropField label={t('props.settings.widthUnit', { defaultValue: 'Unit' })}>
            <select value={canvasWidth.unit} onChange={event => set('canvasMaxWidthType', event.target.value)}>
              <option value="px">px</option>
              <option value="%">%</option>
              <option value="vw">vw</option>
            </select>
          </PropField>
        </PropRow>
        <PropField label={t('editor.canvasPadding', { defaultValue: 'Canvas padding' })}>
          <input
            type="text"
            className="apb-prop-mono"
            value={(settings as any).canvasPadding || ''}
            placeholder='e.g. "16px 24px" (top/bottom left/right)'
            onChange={event => set('canvasPadding', event.target.value)}
          />
        </PropField>
        <PropField label={t('editor.canvasSurface', { defaultValue: 'Page surface' })}>
          <select
            value={(settings as any).canvasSurface || 'none'}
            onChange={event => set('canvasSurface', event.target.value === 'none' ? undefined : event.target.value)}
          >
            <option value="none">{t('editor.canvasSurfaceNone', { defaultValue: 'None (tiles on the page)' })}</option>
            <option value="card">{t('editor.canvasSurfaceCard', { defaultValue: 'One card around the content' })}</option>
            <option value="edge">{t('editor.canvasSurfaceEdge', { defaultValue: 'Edge to edge (embedded apps take the whole width)' })}</option>
          </select>
        </PropField>
        <PropField
          label={t('editor.currentBreakpoint', { defaultValue: 'Current breakpoint' })}
          hint="Mobile: <450px | Tablet: 450-768px | Desktop: 768-1440px | Wide: >1440px"
        >
          <output className="apb-prop-readonly">{settings.currentBreakpoint || 'desktop'}</output>
        </PropField>
      </PropSection>

      <PropSection
        id="settings.presentation"
        icon={<LayoutTemplate />}
        title={t('workbench.presentation', { defaultValue: 'Page presentation' })}
        summary={
          workbench
            ? [t('workbench.workbench', { defaultValue: 'Enterprise workbench' }), settings.brandLabel].filter(Boolean).join(' · ')
            : t('widget.default', { defaultValue: 'Default' })
        }
      >
        <PropField label={t('workbench.presentation', { defaultValue: 'Page presentation' })}>
          <select value={settings.presentationPreset || ''} onChange={event => set('presentationPreset', event.target.value)}>
            <option value="">{t('widget.default', { defaultValue: 'Default' })}</option>
            <option value="workbench">{t('workbench.workbench', { defaultValue: 'Enterprise workbench' })}</option>
          </select>
        </PropField>
        {workbench && (
          <>
            <PropField label={t('workbench.brandLabel', { defaultValue: 'Application label' })}>
              <input type="text" value={settings.brandLabel || ''} onChange={event => set('brandLabel', event.target.value)} />
            </PropField>
            <PrimaryNavigationEditor value={settings.primaryNavigation || '[]'} onChange={value => set('primaryNavigation', value)} />
          </>
        )}
      </PropSection>

      <PageThemeSection settings={settings} onUpdate={onUpdateSettings} />

      <PageFiltersSection />

      <CrossFilterPageSection settings={settings} set={set} />

      <PropSection
        id="settings.queries"
        icon={<Database />}
        title={t('editor.pageQueries', { defaultValue: 'Page queries' })}
        summary={queryNames.length ? queryNames.join(', ') : t('props.panel.none', { defaultValue: 'None' })}
      >
        {/* Named page queries: executed centrally, used by widgets via their name */}
        <PageQueriesSection datasets={datasets} embedded />
      </PropSection>

      {/* Personal data: the page's declarations on its result columns (layout.privacy) */}
      <PagePrivacySection />
    </PropsFrame>
  );
};
