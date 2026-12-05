import { useButtonWorkflow } from './useButtonWorkflow';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { resolveI18n } from '../../utils/textResolve';
import { useTranslation } from 'react-i18next';
import WorkflowService from '../../../services/WorkflowService';
import { useAuth } from '../../../context/AuthContext';
import { ComponentRenderProps } from '../registry';
import { ButtonModuleProperties, ButtonStyleConfig, ButtonSubAction } from './types';
import { SIZE_STYLES, normalizeButtonProperties, resolveIcon } from './buttonConfiguration';
import { useFireEvent } from '../../hooks/useEventManager';
import { WorkflowResultDialog } from '../aggrid/components/WorkflowResultDialog';
import { useActionRequestDialog } from '../aggrid/components/useActionRequestDialog';
import { useConfirm } from '../../../context/ConfirmContext';
import { useOptionalNavigate } from '../../hooks/useOptionalNavigate';
import { useRowBinding } from '../../utils/rowContext';
import { isShown } from '../../components/canvas/ConditionalContainer';

const VARIABLE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;

const buildButtonStyles = (styleConfig: ButtonStyleConfig, editMode: boolean, isExecuting: boolean): React.CSSProperties => {
  const sizeStyle = SIZE_STYLES[styleConfig.size || 'md'];

  return {
    backgroundColor: styleConfig.backgroundColor,
    color: styleConfig.textColor,
    border: `1px solid ${styleConfig.borderColor || 'transparent'}`,
    borderRadius: styleConfig.borderRadius || 'var(--apb-radius-sm, 3px)',
    padding: sizeStyle.padding,
    fontSize: sizeStyle.fontSize,
    ...(styleConfig.fontWeight ? { fontWeight: styleConfig.fontWeight } : {}),
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: `${sizeStyle.gap}px`,
    cursor: editMode ? 'default' : isExecuting ? 'progress' : 'pointer',
    opacity: editMode ? 0.85 : 1,
    width: styleConfig.fullWidth ? '100%' : 'auto',
    whiteSpace: 'nowrap',
    transition: 'background-color 0.2s ease, box-shadow 0.2s ease',
    // flat: no shadow, for buttons that sit inside a surface (list rows, page headers)
    boxShadow: editMode || (styleConfig as any).flat === true ? 'none' : 'var(--apb-shadow)'
  };
};

const buildToggleStyles = (styleConfig: ButtonStyleConfig, editMode: boolean): React.CSSProperties => ({
  backgroundColor: styleConfig.backgroundColor,
  color: styleConfig.textColor,
  border: `1px solid ${styleConfig.borderColor || 'transparent'}`,
  borderLeft: 'none',
  borderRadius: styleConfig.borderRadius
    ? `0 ${styleConfig.borderRadius} ${styleConfig.borderRadius} 0`
    : '0 var(--apb-radius-sm, 3px) var(--apb-radius-sm, 3px) 0',
  padding: '0 10px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: editMode ? 'default' : 'pointer',
  opacity: editMode ? 0.85 : 1,
  transition: 'background-color 0.2s ease'
});

export const ButtonComponent: React.FC<ComponentRenderProps> = ({ component, editMode, onClick }) => {
  const { t } = useTranslation();
  const navigate = useOptionalNavigate();
  const row = useRowBinding();
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const [menuOpen, setMenuOpen] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [workflowResult, setWorkflowResult] = useState<any>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [primaryHovered, setPrimaryHovered] = useState(false);
  const [toggleHovered, setToggleHovered] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const workflowServiceRef = useRef<WorkflowService | null>(null);
  const fireEvent = useFireEvent(component.id);
  const confirm = useConfirm();

  useEffect(() => {
    if (typeof getBackendUrl === 'function' && typeof getApiHeaders === 'function') {
      workflowServiceRef.current = new WorkflowService(getBackendUrl, getApiHeaders);
    }
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const config = useMemo<ButtonModuleProperties>(() => {
    return normalizeButtonProperties(component.properties, component.variant);
  }, [component.properties, component.variant]);

  const { style: styleConfig, mainAction, subActions, dropdownBehavior } = config;
  const hasSubActions = !!(subActions && subActions.length > 0);
  // a 't:key' text is translated like in the other widgets
  const buttonLabel = resolveI18n(component.content || 'Button', t);
  // enabledWhen (binding): the button stays visible but disabled while the binding is falsy.
  const notEnabled = !editMode && component.properties?.enabledWhen !== undefined && !isShown(component.properties.enabledWhen);
  // Position inside its tile: left (default), center, right.
  const buttonAlign = ['center', 'right'].includes(String(component.properties?.align)) ? String(component.properties?.align) : '';

  const baseButtonStyles = useMemo(() => buildButtonStyles(styleConfig, editMode, isExecuting), [styleConfig, editMode, isExecuting]);

  const baseToggleStyles = useMemo(() => buildToggleStyles(styleConfig, editMode), [styleConfig, editMode]);

  const primaryButtonStyle = useMemo(() => {
    const style = { ...baseButtonStyles };
    if (!editMode) {
      const targetBackground = primaryHovered ? styleConfig.hoverBackgroundColor || styleConfig.backgroundColor : styleConfig.backgroundColor;
      style.backgroundColor = targetBackground;
    }
    return style;
  }, [baseButtonStyles, editMode, primaryHovered, styleConfig]);

  const toggleButtonStyle = useMemo(() => {
    const style = { ...baseToggleStyles };
    if (!editMode) {
      style.backgroundColor = toggleHovered ? styleConfig.hoverBackgroundColor || styleConfig.backgroundColor : styleConfig.backgroundColor;
    }
    return style;
  }, [baseToggleStyles, toggleHovered, styleConfig, editMode]);

  const requestDialog = useActionRequestDialog(t);
  const { executeAction, handlePrimaryClick } = useButtonWorkflow({
    askForInputs: requestDialog.ask,
    workflowServiceRef,
    t,
    editMode,
    confirm,
    setIsExecuting,
    user,
    setWorkflowResult,
    onClick,
    fireEvent,
    component,
    isExecuting,
    buttonLabel,
    setActionError,
    row,
    navigate,
    mainAction,
    hasSubActions,
    dropdownBehavior,
    setMenuOpen,
    menuOpen
  });

  const handleDoubleClick = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (editMode) {
        return;
      }

      // Fire onDoubleClick event
      await fireEvent('onDoubleClick', { nativeEvent: event });
    },
    [editMode, fireEvent]
  );

  const handleToggleMenu = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (editMode) {
        onClick?.();
        return;
      }

      setMenuOpen(prev => !prev);
    },
    [editMode, onClick]
  );

  const handleSubActionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>, action: ButtonSubAction) => {
      event.preventDefault();
      event.stopPropagation();

      if (editMode) {
        onClick?.();
        setMenuOpen(false);
        return;
      }

      setMenuOpen(false);
      executeAction(action, action.label);
    },
    [editMode, onClick, executeAction]
  );

  const renderButtonContent = () => {
    const iconNode = resolveIcon(styleConfig.icon, styleConfig.textColor);
    const showText = styleConfig.iconPosition !== 'only';

    return (
      <>
        {styleConfig.iconPosition === 'left' && iconNode}
        {showText && <span>{buttonLabel}</span>}
        {styleConfig.iconPosition === 'right' && iconNode}
        {styleConfig.iconPosition === 'only' && iconNode}
        {isExecuting && !hasSubActions && <Loader2 size={16} className="animate-spin" />}
      </>
    );
  };

  return (
    <div
      ref={wrapperRef}
      style={{
        display: styleConfig.fullWidth || buttonAlign ? 'flex' : 'inline-flex',
        width: styleConfig.fullWidth || buttonAlign ? '100%' : 'auto',
        justifyContent: buttonAlign === 'right' ? 'flex-end' : buttonAlign === 'center' ? 'center' : undefined,
        flexWrap: actionError ? 'wrap' : undefined,
        position: 'relative'
      }}
    >
      <button
        type="button"
        style={notEnabled ? { ...primaryButtonStyle, opacity: 0.5, cursor: 'not-allowed' } : primaryButtonStyle}
        onClick={handlePrimaryClick}
        onDoubleClick={handleDoubleClick}
        disabled={isExecuting || notEnabled}
        className="focus:outline-none"
        title={editMode ? t('widget.button.selectButton', { defaultValue: 'Select the button' }) : buttonLabel}
        onMouseEnter={() => setPrimaryHovered(true)}
        onMouseLeave={() => setPrimaryHovered(false)}
      >
        {renderButtonContent()}
      </button>

      {hasSubActions && (
        <button
          type="button"
          style={toggleButtonStyle}
          onClick={handleToggleMenu}
          disabled={isExecuting}
          className="focus:outline-none"
          title={
            editMode ? t('widget.button.selectButton', { defaultValue: 'Select the button' }) : t('widget.button.moreActions', { defaultValue: 'More actions' })
          }
          onMouseEnter={() => setToggleHovered(true)}
          onMouseLeave={() => setToggleHovered(false)}
        >
          <ChevronDown size={16} />
        </button>
      )}

      {menuOpen && hasSubActions && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            backgroundColor: 'var(--apb-surface, #ffffff)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius)',
            boxShadow: 'var(--apb-shadow-float)',
            minWidth: '220px',
            zIndex: 50,
            overflow: 'hidden'
          }}
        >
          {subActions.map(action => (
            <button
              key={action.id}
              className="w-full flex items-center justify-start gap-2 px-3 py-2 text-sm transition-colors hover:bg-[var(--apb-hover)]"
              style={{ color: 'var(--apb-heading)' }}
              onClick={event => handleSubActionClick(event, action)}
              type="button"
            >
              {resolveIcon(action.icon, 'currentColor')}
              <span className="flex-1 text-left">{action.label}</span>
              {action.allowMultiSelect && (
                <span className="text-xs" style={{ color: 'var(--apb-muted)' }}>
                  {t('widget.button.multiSelect', { defaultValue: 'several rows' })}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {actionError && !editMode && (
        <div
          role="alert"
          style={{
            flexBasis: '100%',
            marginTop: 6,
            fontSize: 12,
            color: 'var(--cs-danger-ink)',
            textAlign: buttonAlign === 'right' ? 'right' : buttonAlign === 'center' ? 'center' : 'left'
          }}
        >
          {actionError}
        </div>
      )}
      {requestDialog.dialog}
      {workflowResult && <WorkflowResultDialog result={workflowResult} onClose={() => setWorkflowResult(null)} />}
    </div>
  );
};

export { VARIABLE_NAME };
