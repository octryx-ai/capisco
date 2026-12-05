import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { ExtendedColDef, ColorStop } from '../../shared/types';
import { clamp, interpolateColor, getReadableTextColor } from './utils/cellColorScale';
import { chipColors, useThemeColorMode } from '../../../../utils/themeDark';
import { uiLocale } from '../../../../../utils/intlLocale';

export interface ParsedStop {
  value: number;
  color: string;
}

const parseStops = (stops: ColorStop[] | undefined): ParsedStop[] => {
  if (!Array.isArray(stops)) {
    return [];
  }

  return stops
    .map((stop) => ({
      value: parseFloat(stop.value ?? ''),
      color: stop.color || '#1c7a52'
    }))
    .filter((stop) => Number.isFinite(stop.value))
    .sort((a, b) => a.value - b.value);
};

/**
 * Stretches the stop values onto a configured value range.
 * Without bounds (or without a real span) the stops stay unchanged - so
 * existing configurations render exactly as before.
 */
export const rescaleStops = (
  stops: ParsedStop[],
  min?: number,
  max?: number
): ParsedStop[] => {
  if (stops.length < 2) return stops;

  const hasMin = Number.isFinite(min as number);
  const hasMax = Number.isFinite(max as number);
  if (!hasMin && !hasMax) return stops;

  const firstStop = stops[0].value;
  const lastStop = stops[stops.length - 1].value;
  const stopSpan = lastStop - firstStop;
  if (stopSpan === 0) return stops;

  const targetMin = hasMin ? (min as number) : firstStop;
  const targetMax = hasMax ? (max as number) : lastStop;
  if (targetMax === targetMin) return stops;

  return stops.map((stop) => ({
    ...stop,
    value: targetMin + ((stop.value - firstStop) / stopSpan) * (targetMax - targetMin)
  }));
};

/** The shown number: the column's decimals and locale, else the grid's formatted value, else the UI locale. */
export const scaleValueText = (value: number, formatted: unknown, decimals?: number, numberLocale?: string): string => {
  if (decimals !== undefined) {
    try {
      return new Intl.NumberFormat(numberLocale || uiLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
    } catch {
      return value.toFixed(decimals);
    }
  }
  return typeof formatted === 'string' && formatted !== '' ? formatted : value.toLocaleString(uiLocale());
};

const getColorForValue = (value: number, stops: ParsedStop[]): string => {
  if (stops.length === 0) {
    return interpolateColor('#1c7a52', '#c02f2f', 0.5);
  }

  if (stops.length === 1) {
    return stops[0].color;
  }

  if (value <= stops[0].value) {
    return stops[0].color;
  }

  if (value >= stops[stops.length - 1].value) {
    return stops[stops.length - 1].color;
  }

  for (let index = 0; index < stops.length - 1; index += 1) {
    const current = stops[index];
    const next = stops[index + 1];

    if (value >= current.value && value <= next.value) {
      const segmentRange = next.value - current.value || 1;
      const ratio = clamp((value - current.value) / segmentRange, 0, 1);
      return interpolateColor(current.color, next.color, ratio);
    }
  }

  return stops[stops.length - 1].color;
};

export const ColorScaleRenderer: React.FC<ICellRendererParams> = (props) => {
  const { value, colDef, valueFormatted } = props;
  // Stops are authored light; in dark mode the cell becomes a dark tint of the same colour.
  const mode = useThemeColorMode();

  if (value === undefined || value === null) {
    return <span>-</span>;
  }

  const numericValue = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(numericValue)) {
    return <span>{value}</span>;
  }

  const extendedColDef = colDef as ExtendedColDef;
  const userParams = extendedColDef?.userProvidedParams;
  const parsedStops = rescaleStops(
    parseStops(userParams?.colorStops),
    userParams?.colorScaleMin,
    userParams?.colorScaleMax
  );
  const scaleColor = getColorForValue(numericValue, parsedStops);
  const shown = chipColors(scaleColor, getReadableTextColor(scaleColor), mode);
  const color = shown.background;
  const textColor = shown.color;

  return (
    <div
      style={{
        width: '100%',
        padding: '4px 8px',
        borderRadius: 'var(--apb-radius)',
        backgroundColor: color,
        color: textColor,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontWeight: 500,
        minHeight: '24px'
      }}
    >
      <span>{scaleValueText(numericValue, valueFormatted, userParams?.decimals, userParams?.numberLocale)}</span>
    </div>
  );
};
