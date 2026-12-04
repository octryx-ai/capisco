import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Core } from 'cytoscape';
import type { VizTheme } from '../../viz/theme';
import { vizAccent, vizToolbarVars } from '../../viz/VizToolbar';

/**
 * Overview map of the graph: every node as a dot in its colour, the visible part as a frame. A click or
 * drag in the map moves the view there.
 */

const W = 176;
const H = 116;
const PAD = 6;

export interface MinimapSnapshot {
  dots: Array<{ x: number; y: number; color: string }>;
  view: { x: number; y: number; w: number; h: number };
  scale: number;
  origin: { x: number; y: number };
}

/** Map coordinates for the model's bounding box and the current extent (pure, for tests). */
export const minimapFrame = (bb: { x1: number; y1: number; w: number; h: number }, width = W, height = H, pad = PAD) => {
  const scale = Math.min((width - 2 * pad) / Math.max(1, bb.w), (height - 2 * pad) / Math.max(1, bb.h));
  const origin = { x: pad + (width - 2 * pad - bb.w * scale) / 2 - bb.x1 * scale, y: pad + (height - 2 * pad - bb.h * scale) / 2 - bb.y1 * scale };
  return {
    scale,
    origin,
    toMap: (p: { x: number; y: number }) => ({ x: origin.x + p.x * scale, y: origin.y + p.y * scale }),
    toModel: (p: { x: number; y: number }) => ({ x: (p.x - origin.x) / scale, y: (p.y - origin.y) / scale })
  };
};

export const GraphMinimap: React.FC<{ cy: Core | null; theme: VizTheme; corner: 'bottom-right' | 'bottom-left' | 'top-right'; version: number }> = ({
  cy,
  theme,
  corner,
  version
}) => {
  const { t } = useTranslation();
  const [snap, setSnap] = useState<MinimapSnapshot | null>(null);
  useEffect(() => {
    if (!cy || typeof (cy as any).on !== 'function') {
      setSnap(null);
      return;
    }
    let frame = 0;
    const draw = () => {
      frame = 0;
      try {
        const visible = cy.nodes(':visible');
        if (visible.empty()) {
          setSnap(null);
          return;
        }
        const bb = visible.boundingBox({});
        const f = minimapFrame(bb);
        const dots = visible.map((n: any) => ({ ...f.toMap(n.position()), color: String(n.data('color') || theme.ink.muted) }));
        const ext = cy.extent();
        const a = f.toMap({ x: ext.x1, y: ext.y1 });
        setSnap({ dots, view: { x: a.x, y: a.y, w: ext.w * f.scale, h: ext.h * f.scale }, scale: f.scale, origin: f.origin });
      } catch {
        setSnap(null);
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    draw();
    cy.on('pan zoom resize position layoutstop add remove', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      cy.off('pan zoom resize position layoutstop add remove', schedule);
    };
  }, [cy, theme, version]);
  if (!cy || !snap) return null;

  const moveTo = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const model = { x: (event.clientX - rect.left - snap.origin.x) / snap.scale, y: (event.clientY - rect.top - snap.origin.y) / snap.scale };
    const zoom = cy.zoom();
    cy.pan({ x: cy.width() / 2 - model.x * zoom, y: cy.height() / 2 - model.y * zoom });
  };
  const [vertical, horizontal] = corner.split('-');
  const accent = vizAccent(theme);
  return (
    <div
      className="apb-vtb__minimap"
      data-graph-minimap=""
      style={{ ...vizToolbarVars(theme), width: W, height: H, [vertical]: 8, [horizontal]: 8 }}
      title={t('widget.graph.toolbar.minimapHint', { defaultValue: 'Overview: click or drag to move the view' })}
    >
      <svg
        width={W}
        height={H}
        role="img"
        aria-label={t('widget.graph.toolbar.minimap', { defaultValue: 'Overview map' })}
        onPointerDown={event => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          moveTo(event);
        }}
        onPointerMove={event => {
          if (event.buttons & 1) moveTo(event);
        }}
      >
        {snap.dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={2.2} fill={d.color} />
        ))}
        <rect
          x={snap.view.x}
          y={snap.view.y}
          width={Math.max(4, snap.view.w)}
          height={Math.max(4, snap.view.h)}
          rx={3}
          fill={accent}
          fillOpacity={0.08}
          stroke={accent}
          strokeWidth={1.25}
        />
      </svg>
    </div>
  );
};
