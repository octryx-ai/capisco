import type {ColumnConfig} from './types';

/** Explicit opt-in flexibility; legacy starting widths retain their behavior. */
export function columnSizing(config: ColumnConfig) {
  const width = config.width ? parseInt(config.width) : NaN;
  const configuredWidth = Number.isFinite(width) && width > 0;
  const requestedMinimum = Number(config.minWidth);
  const minWidth = Number.isFinite(requestedMinimum) && requestedMinimum >= 32
    ? Math.min(10000, requestedMinimum) : configuredWidth ? Math.min(80, width) : 80;
  const flex = Number(config.flex);
  if (Number.isFinite(flex) && flex > 0 && flex <= 100) return {minWidth, flex, suppressSizeToFit:false};
  return configuredWidth
    ? {width, minWidth, flex:0, suppressSizeToFit:true}
    : {width:120, minWidth, maxWidth:Math.max(300, minWidth)};
}
