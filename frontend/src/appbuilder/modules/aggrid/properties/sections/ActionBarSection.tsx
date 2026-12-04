import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, Trash2 } from 'lucide-react';
import { PropGroup, ToggleField } from '../../../../components/props';
import { AppIcon } from '../../../../utils/AppIcon';
import type { ActionButtonConfig } from '../../shared/types';
import { ActionButtonEditor } from './actionbar/ActionButtonEditor';
import { NewActionButtonForm } from './actionbar/NewActionButtonForm';
import { useDialogs } from './actionbar/useDialogs';

interface ActionBarSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
}

const readButtons = (raw: unknown): ActionButtonConfig[] => {
  try {
    if (raw) return JSON.parse(raw as string);
  } catch (e) {
    console.error('Error parsing action buttons:', e);
  }
  return [];
};

/**
 * The action bar above the grid: on/off, collapsed or not, and its buttons -
 * one row per button (preview, what it runs, selection), settings inline.
 * The "collapse filters" switch lives in "Filters" (same compactFilters key).
 */
export const ActionBarSection: React.FC<ActionBarSectionProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const [open, setOpen] = useState<string | null>(null);
  const props = component.properties || {};
  const setProp = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const writeButtons = (buttons: ActionButtonConfig[]) => setProp('actionButtons', JSON.stringify(buttons));
  const updateButton = (id: string, updates: Partial<ActionButtonConfig>) =>
    writeButtons(readButtons(component.properties?.actionButtons).map(button => (button.id === id ? { ...button, ...updates } : button)));
  const buttons = readButtons(props.actionButtons);
  const shown = props.showActionBar === 'true';

  return (
    <>
      <ToggleField
        label={t('editor.showActionBar', { defaultValue: 'Show action bar' })}
        checked={shown}
        onChange={checked => setProp('showActionBar', checked ? 'true' : 'false')}
      />
      {shown && (
        <>
          <ToggleField
            label={t('editor.compactActions', { defaultValue: 'Collapse actions until opened' })}
            checked={props.compactActions === 'true'}
            onChange={checked => setProp('compactActions', checked ? 'true' : 'false')}
          />

          <PropGroup title={t('editor.actionButtons', { defaultValue: 'Action buttons' })}>
            {buttons.length === 0 ? (
              <p className="apb-prop-note">{t('props.actionbar.noButtons', { defaultValue: 'No action buttons defined' })}</p>
            ) : (
              <div className="apb-grid-cols">
                {buttons.map(button => {
                  const isOpen = open === button.id;
                  const transparent = !button.bgColor || button.bgColor === 'transparent';
                  return (
                    <div key={button.id} className="apb-grid-col" data-open={isOpen ? 'true' : 'false'}>
                      <div className="apb-grid-col__head apb-grid-filter__head">
                        <span
                          className="apb-grid-action-chip"
                          style={transparent ? undefined : { background: button.bgColor, color: button.textColor, borderColor: 'transparent' }}
                        >
                          {button.icon && <AppIcon icon={button.icon} size={14} color={button.iconColor || (transparent ? undefined : button.textColor)} />}
                          {button.label}
                        </span>
                        <span className="apb-grid-col__meta" title={button.workflow}>
                          {[
                            button.actionType === 'http' ? `HTTP ${button.httpMethod || 'POST'}` : button.workflow,
                            button.multiSelectAllowed
                              ? t('props.aggrid.selectionMulti', { defaultValue: 'Multi' })
                              : t('props.aggrid.selectionSingle', { defaultValue: 'Single' })
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <span className="apb-grid-col__actions">
                          <button
                            type="button"
                            className="apb-props-iconbutton"
                            aria-expanded={isOpen}
                            title={t('props.common.edit', { defaultValue: 'Edit' })}
                            aria-label={`${t('props.common.edit', { defaultValue: 'Edit' })}: ${button.label}`}
                            onClick={() => setOpen(isOpen ? null : button.id)}
                          >
                            <Settings size={15} />
                          </button>
                          <button
                            type="button"
                            className="apb-props-iconbutton"
                            title={t('props.common.delete', { defaultValue: 'Delete' })}
                            aria-label={`${t('props.common.delete', { defaultValue: 'Delete' })}: ${button.label}`}
                            onClick={() => writeButtons(readButtons(component.properties?.actionButtons).filter(entry => entry.id !== button.id))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </span>
                      </div>
                      {isOpen && (
                        <div className="apb-grid-col__body">
                          <ActionButtonEditor button={button} dialogs={dialogs} onChange={updates => updateButton(button.id, updates)} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </PropGroup>

          <NewActionButtonForm onAdd={button => writeButtons([...readButtons(component.properties?.actionButtons), button])} />
        </>
      )}
    </>
  );
};
