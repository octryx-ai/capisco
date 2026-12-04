import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getCurrentUserRoles, isVisibleForRoles, resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';

/**
 * Several buttons in a row. Per button: label, colours, icon, action and optionally visibleRoles (a
 * comma-separated list, the same pattern as the AG Grid action bar).
 */

interface ButtonDef {
  id: string;
  label: string;
  action?: string;
  bgColor?: string;
  textColor?: string;
  icon?: string;
  visibleRoles?: string;
  target?: string;
}

const parseButtons = (raw: any): ButtonDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((b: any) => b && (b.label !== undefined || b.id !== undefined))
      .map((b: any, index: number) => ({
        id: String(b.id ?? `btn${index + 1}`),
        label: String(b.label ?? b.id ?? `Button ${index + 1}`),
        action: b.action !== undefined && b.action !== null ? String(b.action) : '',
        bgColor: b.bgColor ? String(b.bgColor) : 'var(--cs-accent)',
        textColor: b.textColor ? String(b.textColor) : 'var(--cs-on-accent, #fff)',
        icon: b.icon ? String(b.icon) : '',
        visibleRoles: b.visibleRoles ? String(b.visibleRoles) : '',
        target: b.target !== undefined && b.target !== null ? String(b.target) : ''
      }));
  } catch {
    return [];
  }
};

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const SAMPLE_BUTTONS: ButtonDef[] = [
  { id: 'btn1', label: 'Action A', action: 'a', bgColor: 'var(--cs-accent)', textColor: 'var(--cs-on-accent, #fff)' },
  { id: 'btn2', label: 'Action B', action: 'b', bgColor: 'var(--apb-surface-alt)', textColor: 'var(--apb-heading)' }
];

export const ButtonGroupComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const configured = useMemo(() => parseButtons(props.buttons), [props.buttons]);
  const allButtons = configured.length > 0 ? configured : editMode ? SAMPLE_BUTTONS : [];

  // Role-based visibility; in the editor show all the buttons
  const userRoles = getCurrentUserRoles();
  const buttons = editMode ? allButtons : allButtons.filter(b => isVisibleForRoles(b.visibleRoles, userRoles));

  const align = String(props.align || 'left');
  const gap = asNumber(props.gap, 8);
  const size = String(props.size || 'md');
  const fullWidth = asBool(props.fullWidth, false);

  const padding = size === 'sm' ? '4px 10px' : size === 'lg' ? '10px 20px' : '7px 14px';
  const fontSize = size === 'sm' ? '12px' : size === 'lg' ? '15px' : '13px';
  const iconSize = size === 'sm' ? 13 : size === 'lg' ? 18 : 15;

  if (buttons.length === 0) {
    return (
      <div style={{ color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
        {editMode ? t('widget.buttongroup.editHint', { defaultValue: 'Button group: maintain the buttons in the properties' }) : ''}
      </div>
    );
  }

  const fire = (button: ButtonDef) => {
    if (editMode) return;
    const eventName = String(props.eventName || 'appbuilder-button-action');
    document.dispatchEvent(
      new CustomEvent(eventName, {
        detail: {
          componentId: component.id,
          buttonId: button.id,
          action: button.action || button.id,
          label: resolveI18n(button.label, t),
          target: button.target || undefined
        }
      })
    );
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: `${gap}px`,
        width: '100%',
        justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start'
      }}
    >
      {buttons.map(button => {
        const resolved = resolveIcon(button.icon);
        const IconComponent = resolved.Component;
        return (
          <button
            key={button.id}
            type="button"
            onClick={() => fire(button)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding,
              fontSize,
              backgroundColor: button.bgColor,
              color: button.textColor,
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: editMode ? 'default' : 'pointer',
              flex: fullWidth ? 1 : '0 0 auto',
              justifyContent: fullWidth ? 'center' : 'flex-start'
            }}
          >
            {IconComponent && (resolved.source === 'lucide' ? (
              <IconComponent size={iconSize} style={{ color: button.textColor }} />
            ) : (
              <IconComponent size={iconSize} style={{ color: button.textColor }} />
            ))}
            <span>{resolveAll(resolveI18n(button.label, t)) || button.id}</span>
          </button>
        );
      })}
    </div>
  );
};
