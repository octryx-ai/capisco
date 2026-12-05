import type { TFunc } from '../../../utils/translateFunction';

// ROC-only copy: kept in the frontend so this change does not alter backend namespaces.
// Every text is an i18n key with its English default; other languages come from the database.
export const observedText = (t: TFunc) => ({
  mode: t('receiverOperatingCurve.observed.mode', { defaultValue: 'Curve mode' }),
  legacy: t('receiverOperatingCurve.observed.legacy', { defaultValue: 'Existing ROC / AUC' }),
  observed: t('receiverOperatingCurve.observed.observed', { defaultValue: 'Observed points only' }),
  series: t('receiverOperatingCurve.observed.series', { defaultValue: 'Series field' }),
  seriesFormat: t('receiverOperatingCurve.observed.seriesFormat', { defaultValue: 'Series values' }),
  seriesText: t('receiverOperatingCurve.observed.seriesText', { defaultValue: 'Show as they are' }),
  seriesTenant: t('receiverOperatingCurve.observed.seriesTenant', { defaultValue: 'Tenant id - show the tenant name' }),
  seriesColumn: t('receiverOperatingCurve.observed.seriesColumn', { defaultValue: 'Series' }),
  order: t('receiverOperatingCurve.observed.order', { defaultValue: 'Point order at equal FPR (optional)' }),
  geometry: t('receiverOperatingCurve.observed.geometry', { defaultValue: 'Point geometry' }),
  points: t('receiverOperatingCurve.observed.points', { defaultValue: 'Points only' }),
  after: t('receiverOperatingCurve.observed.after', { defaultValue: 'Steps: horizontal then vertical' }),
  before: t('receiverOperatingCurve.observed.before', { defaultValue: 'Steps: vertical then horizontal' }),
  scale: t('receiverOperatingCurve.observed.scale', { defaultValue: 'FPR axis' }),
  linear: t('receiverOperatingCurve.observed.linear', { defaultValue: 'Linear' }),
  log: t('receiverOperatingCurve.observed.log', { defaultValue: 'Logarithmic' }),
  min: t('receiverOperatingCurve.observed.min', { defaultValue: 'Minimum FPR' }),
  max: t('receiverOperatingCurve.observed.max', { defaultValue: 'Maximum FPR' }),
  ticks: t('receiverOperatingCurve.observed.ticks', { defaultValue: 'FPR ticks (optional)' }),
  ticksHint: t('receiverOperatingCurve.observed.ticksHint', {
    defaultValue: 'Rates in [0,1], comma separated (0.01 = 1%); only those inside the range are drawn. Empty: decades (log) or quarters (linear).'
  }),
  tooltip: t('receiverOperatingCurve.observed.tooltip', { defaultValue: 'Tooltip fields' }),
  field: t('receiverOperatingCurve.observed.field', { defaultValue: 'Source field' }),
  label: t('receiverOperatingCurve.observed.label', { defaultValue: 'Label' }),
  format: t('receiverOperatingCurve.observed.format', { defaultValue: 'Format' }),
  add: t('receiverOperatingCurve.observed.add', { defaultValue: 'Add field' }),
  remove: t('receiverOperatingCurve.observed.remove', { defaultValue: 'Remove' }),
  note: t('receiverOperatingCurve.observed.note', { defaultValue: 'Observed stages only; no interpolated operating points, AUC or winner assessment.' }),
  zero: t('receiverOperatingCurve.observed.zero', { defaultValue: 'FPR=0 points omitted on the log axis (retained in the table):' }),
  truncated: t('receiverOperatingCurve.observed.truncated', { defaultValue: 'Source rows may be truncated.' }),
  unavailable: t('receiverOperatingCurve.observed.unavailable', { defaultValue: 'Points with unavailable rates:' }),
  invalid: t('receiverOperatingCurve.observed.invalid', { defaultValue: 'Invalid rates outside [0,1] or non-finite:' }),
  domain: t('receiverOperatingCurve.observed.domain', { defaultValue: 'Invalid FPR range: 0 ≤ minimum < maximum ≤ 1; logarithmic minimum > 0.' }),
  empty: t('receiverOperatingCurve.observed.empty', { defaultValue: 'No observed points in the selected FPR range.' }),
  missing: t('receiverOperatingCurve.observed.missing', { defaultValue: 'Configure FPR and TPR source fields.' }),
  zoom: t('receiverOperatingCurve.observed.zoom', { defaultValue: 'The axis limits the view; the table retains all observed points.' }),
  nativeCut: t('receiverOperatingCurve.observed.nativeCut', { defaultValue: 'Native cut' }),
  string: t('receiverOperatingCurve.observed.string', { defaultValue: 'Text' }),
  decimal: t('receiverOperatingCurve.observed.decimal', { defaultValue: 'Number' }),
  integer: t('receiverOperatingCurve.observed.integer', { defaultValue: 'Integer' }),
  percent: t('receiverOperatingCurve.observed.percent', { defaultValue: 'Percent' })
});
