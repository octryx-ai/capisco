import type { VizTheme } from '../../../viz/theme';
import type { StatusLevel } from '../look/tokens';
import type { TickStep } from '../timeScale';
import type { TimelineEvent } from '../labelLayout';
import type { TFunc } from '../../../../utils/translateFunction';

/** An event as the styled views draw it. */
export interface StyledEvent extends TimelineEvent {
  row: Record<string, any>;
  level: StatusLevel;
  /** Colour of its shape (category look). */
  color: string;
  /** Lane value (lanes style). */
  lane: string;
  /** Number behind the marker size and the top-N pills. */
  value: number | null;
  /** Icon key (track and card styles). */
  icon: string;
}

/** What hover, tooltip and click act on: one event or a bundle of them. */
export interface HoverTarget { id: string; cluster: boolean; events: TimelineEvent[] }

export interface MarkerView { key: number; label: string; color: string; now: boolean; time: number }

export interface AxisModel {
  ticks: number[];
  bands: Array<{ start: number; end: number }>;
  step: TickStep;
  major: TickStep;
}

/** Everything a styled view needs; the parent owns data, range and interaction. */
export interface ViewProps {
  theme: VizTheme;
  width: number;
  plotLeft: number;
  plotW: number;
  lo: number;
  hi: number;
  toX: (time: number) => number;
  axis: AxisModel;
  markers: MarkerView[];
  timeZone: string;
  locale: string;
  selected: string | null;
  hoverId: string | null;
  onHover: (target: HoverTarget | null, clientX?: number, clientY?: number) => void;
  onActivate: (target: HoverTarget) => void;
  t: TFunc;
}
