import React from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Laptop, Monitor, Plus, Smartphone, Tablet } from 'lucide-react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';

const VIEWPORTS = [
  { id: 'fluid', label: 'Fluid', icon: null },
  { id: 'desktop', label: '1440', icon: <Monitor size={11} /> },
  { id: 'laptop', label: '1280', icon: <Laptop size={11} /> },
  { id: 'tablet', label: '768', icon: <Tablet size={11} /> },
  { id: 'mobile', label: '390', icon: <Smartphone size={11} /> }
] as const;

const ZOOMS = ['fit', 75, 85, 100] as const;

/** The bar above the canvas: quick insert, section/widget counts, viewport presets, zoom and shortcuts. */
export const CanvasViewControls: React.FC<{
  onOpenQuickInsert: () => void;
  onOpenShortcuts: () => void;
}> = ({ onOpenQuickInsert, onOpenShortcuts }) => {
  const { t } = useTranslation();
  const { containers, canvasViewport, setCanvasViewport, canvasZoom, setCanvasZoom } = useAppBuilderStore(
    (state) => ({
      containers: state.containers,
      canvasViewport: state.canvasViewport,
      setCanvasViewport: state.setCanvasViewport,
      canvasZoom: state.canvasZoom,
      setCanvasZoom: state.setCanvasZoom,
    }),
    shallow
  );
  const totalWidgetCount = containers.reduce((sum, c) => sum + c.components.length, 0);

  return (
    <div className="ab-canvas-bar">
      <div className="ab-canvas-bar-group">
        <button
          type="button"
          className="ab-btn ab-quick-btn"
          onClick={onOpenQuickInsert}
          title={t('editor.quickInsertHint', { defaultValue: 'Quick Insert widget, blueprint or command (/)' })}
        >
          <Plus size={12} />
          <span>{t('editor.quickInsert', { defaultValue: 'Quick insert' })}</span>
          <kbd className="ab-kbd">/</kbd>
        </button>
        <span className="ab-canvas-meta">
          {containers.length} {containers.length === 1 ? 'section' : 'sections'} · {totalWidgetCount} {totalWidgetCount === 1 ? 'widget' : 'widgets'}
        </span>
      </div>

      <div className="ab-seg" role="group" aria-label={t('editor.canvasViewport', { defaultValue: 'Canvas viewport' })}>
        {VIEWPORTS.map((vp) => (
          <button
            key={vp.id}
            type="button"
            className="ab-seg-btn ab-seg-btn-xs"
            data-active={canvasViewport === vp.id || undefined}
            onClick={() => {
              setCanvasViewport(vp.id);
              if (vp.id === 'desktop' || vp.id === 'laptop') {
                setCanvasZoom('fit');
              } else if (vp.id === 'fluid' && canvasZoom === 'fit') {
                setCanvasZoom(100);
              }
            }}
          >
            {vp.icon}
            <span>{vp.label}</span>
          </button>
        ))}
      </div>

      <div className="ab-canvas-bar-group">
        <div className="ab-seg" role="group" aria-label={t('editor.canvasZoom', { defaultValue: 'Canvas zoom' })}>
          {ZOOMS.map((z) => (
            <button
              key={String(z)}
              type="button"
              className="ab-seg-btn ab-seg-btn-xs"
              data-active={canvasZoom === z || undefined}
              onClick={() => setCanvasZoom(z)}
            >
              {z === 'fit' ? 'Fit' : `${z}%`}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ab-btn ab-btn-icon"
          style={{ width: 24, height: 24 }}
          onClick={onOpenShortcuts}
          title={t('editor.shortcutsTitle', { defaultValue: 'Keyboard shortcuts (?)' })}
          aria-label={t('editor.shortcutsTitle', { defaultValue: 'Keyboard shortcuts' })}
        >
          <Keyboard size={13} />
        </button>
      </div>
    </div>
  );
};
