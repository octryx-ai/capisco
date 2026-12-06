import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Expand, Eye, EyeOff, ListFilter, Map as MapIcon, Move, Network, Orbit, RefreshCw, Scan, Search, Shrink, ZoomIn, ZoomOut } from 'lucide-react';
import type { VizTheme } from '../../viz/theme';
import { resolveI18n } from '../../utils/textResolve';
import { PopoverSection, Segmented, SwitchRow, ToolButton, ToolGroup, ToolPopover, vizToolbarVars } from '../../viz/VizToolbar';
import type { ControlSwitch } from './graphVisuals';
import type { GraphStyleName } from './graphPresets';

/**
 * The graph's floating toolbar: 'basic' has zoom, fit, hide on click, reload and full screen; 'full' adds arrangement
 * and density pills, a View popover, a Filter popover and the overview map. Types and outcomes are filtered by the
 * legend chips above the canvas.
 */

export type GraphDensity = 'compact' | 'standard' | 'wide';

export interface GraphViewerState {
  layout: string;
  curve: 'curved' | 'straight';
  nodeLabels: boolean;
  edgeLabels: boolean;
  /** 0 = all edges. */
  maxEdges: number;
  density: GraphDensity;
  /** Derived from the density (and the style): multipliers around 1. */
  distance: number;
  spread: number;
  nodeScale: number;
  /** Growth after an auto-fit that zoomed out too far to read icons (graphReadableFit); absent = 1. */
  fitGrowth?: number;
}

export type ToolbarMode = 'full' | 'basic' | 'off';
export type ToolbarPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

/**
 * toolbar: 'on' (full) | 'basic' | 'off'. Unset: full when the page had the
 * former control panel switched on (controlPanel), basic otherwise - the same
 * buttons an existing graph always had, now inside the canvas.
 */
export const toolbarMode = (toolbar: unknown, controlPanel: unknown): ToolbarMode => {
  const v = String(toolbar ?? '')
    .trim()
    .toLowerCase();
  if (v === 'off' || v === 'false') return 'off';
  if (v === 'basic') return 'basic';
  if (v === 'on' || v === 'true' || v === 'full') return 'full';
  const legacy = String(controlPanel ?? '')
    .trim()
    .toLowerCase();
  return legacy === 'on' || legacy === 'true' ? 'full' : 'basic';
};

export const toolbarPosition = (raw: unknown): ToolbarPosition => {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return v === 'top-left' || v === 'bottom-right' || v === 'bottom-left' ? v : 'top-right';
};

/** The three arrangements the toolbar offers, and the layout each one runs. */
export const TOOLBAR_LAYOUTS = { radial: 'radial', hierarchical: 'breadthfirst', free: 'manual' } as const;
export type ToolbarLayout = keyof typeof TOOLBAR_LAYOUTS;

/** Which arrangement button is on for a layout: the force/circle/grid drawings count as free arrangement. */
export const toolbarLayoutOf = (layout: string): ToolbarLayout =>
  layout === 'radial' || layout === 'concentric' ? 'radial' : layout === 'breadthfirst' ? 'hierarchical' : 'free';

/** layoutDefault: 'radial' | 'hierarchical' | 'free' -> the viewer's starting layout (undefined = the configured layout). */
export const layoutFromDefault = (raw: unknown): string | undefined => {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase() as ToolbarLayout;
  return v in TOOLBAR_LAYOUTS ? TOOLBAR_LAYOUTS[v] : undefined;
};

export const parseDensity = (raw: unknown): GraphDensity => {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return v === 'compact' || v === 'wide' ? v : 'standard';
};

/**
 * Layout spacing and node size for a density; cards are already big and get gentler steps. `base` is the page's own
 * node size factor.
 */
export const densityTuning = (density: GraphDensity, style: GraphStyleName, base = 1): { distance: number; spread: number; nodeScale: number } => {
  const card = style === 'card';
  const steps = {
    compact: card ? { distance: 0.8, spread: 0.85, nodeScale: 0.9 } : { distance: 0.7, spread: 0.8, nodeScale: 0.85 },
    standard: { distance: 1, spread: 1, nodeScale: 1 },
    wide: card ? { distance: 1.35, spread: 1.25, nodeScale: 1 } : { distance: 1.45, spread: 1.35, nodeScale: 1.05 }
  }[density];
  return { ...steps, nodeScale: Math.max(0.5, Math.min(2.5, Math.round(steps.nodeScale * base * 100) / 100)) };
};

/** "Strongest connections": the heaviest N edges (0 = all), plus the page's own limit when it set another one. */
export const strongestChoices = (configured: number): number[] =>
  Array.from(new Set([10, 25, ...(configured > 0 ? [configured] : []), 0])).sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));

export interface FindableNode {
  id: string;
  label: string;
  group?: string;
  color?: string;
  typeLabel?: string;
}

/** Type-ahead: nodes whose caption (or id) contains the text, captions starting with it first. */
export const matchNodes = (nodes: FindableNode[], query: string, limit = 8): FindableNode[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits = nodes.filter(n => n.label.toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
  return hits
    .sort((a, b) => Number(!a.label.toLowerCase().startsWith(q)) - Number(!b.label.toLowerCase().startsWith(q)) || a.label.localeCompare(b.label))
    .slice(0, limit);
};

interface ToolbarProps {
  theme: VizTheme;
  mode: ToolbarMode;
  position: ToolbarPosition;
  state: GraphViewerState;
  onChange: (patch: Partial<GraphViewerState>) => void;
  onZoom: (factor: number) => void;
  onFit: () => void;
  onReload: () => void;
  fullscreen: boolean;
  onFullscreen: () => void;
  hideMode: boolean;
  onHideMode: () => void;
  minimap: boolean;
  onMinimap: () => void;
  switches: ControlSwitch[];
  switchValue: (param: string) => string;
  onSwitch: (param: string, value: string) => void;
  nodes: FindableNode[];
  onFind: (id: string) => void;
  configuredMaxEdges: number;
  edgeCaptions: boolean;
}

export const GraphToolbar: React.FC<ToolbarProps> = props => {
  const { t } = useTranslation();
  const { theme, mode, position, state, onChange } = props;
  const [open, setOpen] = useState<'view' | 'filter' | null>(null);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const hits = useMemo(() => matchNodes(props.nodes, query), [props.nodes, query]);
  if (mode === 'off') return null;
  const full = mode === 'full';
  const [vertical, horizontal] = position.split('-') as ['top' | 'bottom', 'left' | 'right'];
  const popover = { align: horizontal, placement: vertical === 'top' ? 'below' : 'above' } as const;
  const size = 14;
  const filtersOn = state.maxEdges > 0 ? 1 : 0;
  const choose = (id: string) => {
    props.onFind(id);
    setQuery('');
    setCursor(0);
    setOpen(null);
  };

  return (
    <div
      className="apb-vtb apb-graph-toolbar"
      data-graph-toolbar={mode}
      role="toolbar"
      aria-label={t('widget.graph.toolbar.label', { defaultValue: 'Graph tools' })}
      style={{ ...vizToolbarVars(theme), position: 'absolute', zIndex: 6, [vertical]: 8, [horizontal]: 8 }}
      onMouseDown={event => event.stopPropagation()}
    >
      {full && (
        <ToolGroup label={t('widget.graph.toolbar.arrange', { defaultValue: 'Arrangement' })}>
          <Segmented
            name="layout"
            iconOnly
            label={t('widget.graph.toolbar.arrange', { defaultValue: 'Arrangement' })}
            value={toolbarLayoutOf(state.layout)}
            onChange={value => onChange({ layout: TOOLBAR_LAYOUTS[value] })}
            items={[
              {
                value: 'radial',
                label: t('widget.graph.toolbar.radial', { defaultValue: 'Radial - the focus node in the middle' }),
                icon: <Orbit size={size} aria-hidden />
              },
              {
                value: 'hierarchical',
                label: t('widget.graph.toolbar.hierarchical', { defaultValue: 'In levels' }),
                icon: <Network size={size} aria-hidden />
              },
              {
                value: 'free',
                label: t('widget.graph.toolbar.free', { defaultValue: 'Free - drag nodes, positions stay' }),
                icon: <Move size={size} aria-hidden />
              }
            ]}
          />
          <Segmented
            name="density"
            label={t('widget.graph.toolbar.density', { defaultValue: 'Density' })}
            value={state.density}
            onChange={value => onChange({ density: value })}
            items={[
              { value: 'compact', label: t('widget.graph.toolbar.compact', { defaultValue: 'Compact' }) },
              { value: 'standard', label: t('widget.graph.toolbar.standard', { defaultValue: 'Standard' }) },
              { value: 'wide', label: t('widget.graph.toolbar.wide', { defaultValue: 'Wide' }) }
            ]}
          />
        </ToolGroup>
      )}
      {full && (
        <ToolGroup>
          <ToolPopover
            {...popover}
            action="view"
            label={t('widget.graph.toolbar.view', { defaultValue: 'View' })}
            icon={<Eye size={size} aria-hidden />}
            open={open === 'view'}
            onOpenChange={o => setOpen(o ? 'view' : null)}
          >
            <PopoverSection title={t('widget.graph.toolbar.show', { defaultValue: 'Show' })}>
              {props.edgeCaptions && (
                <SwitchRow
                  name="amounts"
                  label={t('widget.graph.toolbar.amounts', { defaultValue: 'Amounts on the edges' })}
                  checked={state.edgeLabels}
                  onChange={v => onChange({ edgeLabels: v })}
                />
              )}
              <SwitchRow
                name="captions"
                label={t('widget.graph.toolbar.captions', { defaultValue: 'Node captions' })}
                checked={state.nodeLabels}
                onChange={v => onChange({ nodeLabels: v })}
              />
              <SwitchRow
                name="curved"
                label={t('widget.graph.toolbar.curved', { defaultValue: 'Curved edges' })}
                checked={state.curve === 'curved'}
                onChange={v => onChange({ curve: v ? 'curved' : 'straight' })}
              />
            </PopoverSection>
            {props.switches.length > 0 && (
              <PopoverSection title={t('widget.graph.toolbar.data', { defaultValue: 'Data' })}>
                {props.switches.map(sw => (
                  <div key={sw.param} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 12, marginBottom: 4 }}>{resolveI18n(sw.label, t)}</div>
                    <Segmented
                      name={`switch-${sw.param}`}
                      label={resolveI18n(sw.label, t)}
                      value={props.switchValue(sw.param) || sw.options[0].value}
                      onChange={value => props.onSwitch(sw.param, value)}
                      items={sw.options.map(o => ({ value: o.value, label: resolveI18n(o.label, t) }))}
                    />
                  </div>
                ))}
              </PopoverSection>
            )}
          </ToolPopover>
          <ToolPopover
            {...popover}
            action="filter"
            width={272}
            label={t('widget.graph.toolbar.filter', { defaultValue: 'Filter and find' })}
            icon={<ListFilter size={size} aria-hidden />}
            badge={filtersOn ? String(filtersOn) : undefined}
            open={open === 'filter'}
            onOpenChange={o => setOpen(o ? 'filter' : null)}
          >
            <PopoverSection title={t('widget.graph.toolbar.find', { defaultValue: 'Find a node' })}>
              <div className="apb-vtb__field-wrap">
                <Search size={14} aria-hidden />
                <input
                  className="apb-vtb__field"
                  type="search"
                  role="combobox"
                  aria-expanded={hits.length > 0}
                  aria-controls="apb-graph-find-list"
                  autoFocus
                  aria-label={t('widget.graph.toolbar.find', { defaultValue: 'Find a node' })}
                  placeholder={t('widget.graph.toolbar.findPlaceholder', { defaultValue: 'Name or id' })}
                  value={query}
                  onChange={event => {
                    setQuery(event.target.value);
                    setCursor(0);
                  }}
                  onKeyDown={event => {
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setCursor(c => Math.min(hits.length - 1, c + 1));
                    }
                    if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setCursor(c => Math.max(0, c - 1));
                    }
                    if (event.key === 'Enter' && hits[cursor]) {
                      event.preventDefault();
                      choose(hits[cursor].id);
                    }
                  }}
                />
              </div>
              {hits.length > 0 && (
                <ul id="apb-graph-find-list" role="listbox" className="apb-vtb__options">
                  {hits.map((n, i) => (
                    <li
                      key={n.id}
                      role="option"
                      aria-selected={i === cursor}
                      className="apb-vtb__option"
                      data-find-node={n.id}
                      onMouseDown={event => {
                        event.preventDefault();
                        choose(n.id);
                      }}
                      onMouseEnter={() => setCursor(i)}
                    >
                      <span className="apb-vtb__dot" style={{ background: n.color || theme.ink.muted }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.label}</span>
                      {n.typeLabel && <small>{n.typeLabel}</small>}
                    </li>
                  ))}
                </ul>
              )}
              {query.trim() && hits.length === 0 && (
                <div className="apb-vtb__pop-note">{t('widget.graph.toolbar.noMatch', { defaultValue: 'No node matches.' })}</div>
              )}
            </PopoverSection>
            <PopoverSection title={t('widget.graph.toolbar.strongest', { defaultValue: 'Strongest connections' })}>
              <Segmented
                name="strongest"
                label={t('widget.graph.toolbar.strongest', { defaultValue: 'Strongest connections' })}
                value={String(state.maxEdges)}
                onChange={value => onChange({ maxEdges: Number(value) })}
                items={strongestChoices(props.configuredMaxEdges).map(n => ({
                  value: String(n),
                  label:
                    n === 0
                      ? t('widget.graph.toolbar.all', { defaultValue: 'All' })
                      : t('widget.graph.toolbar.top', { defaultValue: 'Top {{count}}', count: n })
                }))}
              />
              <div className="apb-vtb__pop-note">
                {t('widget.graph.toolbar.legendNote', { defaultValue: 'Types and outcomes: click them in the legend to hide or show them.' })}
              </div>
            </PopoverSection>
          </ToolPopover>
          <ToolButton
            action="minimap"
            label={t('widget.graph.toolbar.minimap', { defaultValue: 'Overview map' })}
            pressed={props.minimap}
            onClick={props.onMinimap}
          >
            <MapIcon size={size} aria-hidden />
          </ToolButton>
        </ToolGroup>
      )}
      <ToolGroup>
        <ToolButton action="zoom-out" label={t('widget.zoomOut', { defaultValue: 'Zoom out' })} onClick={() => props.onZoom(1 / 1.3)}>
          <ZoomOut size={size} aria-hidden />
        </ToolButton>
        <ToolButton action="zoom-in" label={t('widget.zoomIn', { defaultValue: 'Zoom in' })} onClick={() => props.onZoom(1.3)}>
          <ZoomIn size={size} aria-hidden />
        </ToolButton>
        <ToolButton action="fit" label={t('widget.graph.fitAll', { defaultValue: 'Fit everything' })} onClick={props.onFit}>
          <Scan size={size} aria-hidden />
        </ToolButton>
      </ToolGroup>
      <ToolGroup>
        <ToolButton
          action="hide"
          label={t('widget.graph.hideOnClick', { defaultValue: 'Hide nodes on click' })}
          pressed={props.hideMode}
          onClick={props.onHideMode}
        >
          <EyeOff size={size} aria-hidden />
        </ToolButton>
        <ToolButton action="reload" label={t('widget.reload', { defaultValue: 'Reload' })} onClick={props.onReload}>
          <RefreshCw size={size} aria-hidden />
        </ToolButton>
        <ToolButton
          action="fullscreen"
          label={
            props.fullscreen
              ? t('widget.graph.exitFullscreen', { defaultValue: 'Leave full screen' })
              : t('widget.graph.fullscreen', { defaultValue: 'Full screen' })
          }
          onClick={props.onFullscreen}
        >
          {props.fullscreen ? <Shrink size={size} aria-hidden /> : <Expand size={size} aria-hidden />}
        </ToolButton>
      </ToolGroup>
    </div>
  );
};
