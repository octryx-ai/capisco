import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { workspaceIconColor } from '../../hooks/useWorkspaces';
import { ALL_ICONS, SUGGESTED_ICONS } from './workspaceDraft';
import WorkspaceColorPicker from './WorkspaceColorPicker';
import { radioKeys } from './radioKeys';
import './Workspaces.css';

export const WorkspaceTileIcon: React.FC<{ icon: string; color: string; size: number }> = ({ icon, color, size }) => (
  <span className="wsa-tile" style={{ width: size, height: size, background: color, color: workspaceIconColor(color) }} aria-hidden="true">
    <AppIcon icon={icon} fallback="LayoutGrid" size={Math.round(size * 0.58)} color="currentColor" />
  </span>
);

interface Props {
  icon: string;
  color: string;
  name: string;
  appCount: number;
  onChange: (patch: { icon?: string; color?: string }) => void;
  disabled?: boolean;
}

/** Icon search and pick, colour and a preview of the workspace tile, as the switcher shows it. */
const WorkspaceIconCard: React.FC<Props> = ({ icon, color, name, appCount, onChange, disabled }) => {
  const { t } = useTranslation();
  const [iconQuery, setIconQuery] = useState('');
  const icons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return SUGGESTED_ICONS;
    return ALL_ICONS.filter(each => each.toLowerCase().includes(q)).slice(0, 48);
  }, [iconQuery]);

  return (
    <div className="wsa-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2>{t('workspaces.icon', { defaultValue: 'Icon' })}</h2>
        <input
          type="search"
          className="wsa-input"
          style={{ width: 240 }}
          value={iconQuery}
          disabled={disabled}
          onChange={e => setIconQuery(e.target.value)}
          placeholder={t('workspaces.iconSearch', { defaultValue: 'Search icons, e.g. chart' })}
          aria-label={t('workspaces.iconSearch', { defaultValue: 'Search icons, e.g. chart' })}
        />
      </div>
      <div
        className="wsa-icons"
        role="radiogroup"
        aria-label={t('workspaces.icon', { defaultValue: 'Icon' })}
        onKeyDown={disabled ? undefined : radioKeys(icons, icons.includes(icon) ? icon : icons[0], next => onChange({ icon: next }), 8)}
      >
        {icons.map(each => (
          <button
            key={each}
            type="button"
            role="radio"
            className="wsa-icon"
            aria-checked={icon === each}
            disabled={disabled}
            tabIndex={icon === each || (!icons.includes(icon) && each === icons[0]) ? 0 : -1}
            title={each}
            aria-label={each}
            onClick={() => onChange({ icon: each })}
          >
            <AppIcon icon={each} fallback="LayoutGrid" size={20} color="currentColor" />
          </button>
        ))}
        {icons.length === 0 && <span className="wsa-empty">{t('workspaces.noIcon', { defaultValue: 'No icon matches.' })}</span>}
      </div>

      {!disabled && <WorkspaceColorPicker value={color} onChange={next => onChange({ color: next })} />}
      <div className="wsa-preview" aria-label={t('workspaces.preview', { defaultValue: 'Preview' })}>
        <span className="wsa-switch-row">
          <WorkspaceTileIcon icon={icon} color={color} size={36} />
          <span>
            <b>{name || t('workspaces.unnamed', { defaultValue: 'New workspace' })}</b>
            <small>{t('workspaces.appCount', { defaultValue: '{{count}} applications', count: appCount })}</small>
          </span>
        </span>
      </div>
    </div>
  );
};

export default WorkspaceIconCard;
