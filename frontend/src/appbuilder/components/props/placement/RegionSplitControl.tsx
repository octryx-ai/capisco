import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container } from '../../../types';
import { columnCount, regionSplit, resizeRegions } from '../../canvas/layoutEditing';

/** Range changes are previews; one completed gesture is one Builder undo step. */
export function RegionSplitControl({ parent, componentId, onUpdateContainer }: {
  parent: Container; componentId: string;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const count = columnCount(parent.columnCount);
  const split = regionSplit(parent, count);
  const scope = JSON.stringify([parent.id, componentId, count, split, parent.columnFlow]);
  const session = useRef<{ scope: string; value: number } | null>(null);
  const cancelled = useRef(false);
  const [preview, setPreview] = useState<{ scope: string; value: number } | null>(null);
  useEffect(() => {
    session.current = null;
    cancelled.current = false;
    setPreview(null);
  }, [scope]);
  const value = preview?.scope === scope ? preview.value : split;
  const primary = Math.round(value / count * 100);
  const contextWidth = Math.round((count - value) / count * 100);
  const cancel = () => {
    session.current = null;
    cancelled.current = true;
    setPreview(null);
  };
  const finish = () => {
    const active = session.current;
    const discard = cancelled.current;
    session.current = null;
    cancelled.current = false;
    setPreview(null);
    if (discard || !active || active.scope !== scope) return;
    const updates = resizeRegions(parent, active.value);
    if (updates) onUpdateContainer(parent.id, updates);
  };
  return <div className="apb-prop-field" data-prop-field>
    <label htmlFor={id} className="apb-prop-field__label" data-prop-label>{t('properties.shared.split', { defaultValue: 'Shared area widths' })}</label>
    <input id={id} type="range" min={1} max={count - 1} step={1} value={value} aria-describedby={`${id}-value`}
      onChange={event => {
        if (cancelled.current) return;
        const next = Number(event.target.value);
        if (!Number.isInteger(next) || next < 1 || next >= count) return;
        session.current = { scope, value: next };
        setPreview(session.current);
      }}
      onPointerDown={event => {
        cancelled.current = false;
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerUp={finish} onBlur={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); }
        else cancelled.current = false;
      }}
      onKeyUp={event => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) finish();
      }} />
    <p id={`${id}-value`} className="apb-prop-field__hint">{t('properties.shared.splitValue', {
      defaultValue: 'Main {{primary}}% · Context {{contextWidth}}%', primary: primary, contextWidth: contextWidth
    })}</p>
  </div>;
}
