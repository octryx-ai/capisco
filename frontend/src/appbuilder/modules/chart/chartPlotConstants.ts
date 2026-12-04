const MAX_SERIES = 8;
/**
 * recharts' defaults for an axis band (XAxis.height, YAxis.width). They are
 * the basis the title strip is added to - whoever sets the size has to account
 * for the label band as well, otherwise the title takes the space away from
 * the numbers.
 */
const X_AXIS_BAND = 30;
const Y_AXIS_BAND = 60;
/** Pie charts are no good for many values. */
const MAX_PIE_SLICES = 6;
/**
 * The bundled rest. The KEY is the recharts dataKey and stays an opaque
 * token; the label the user reads is looked up inside the component, so that
 * it follows the language rather than the moment of import.
 */
const OTHER_KEY = '__other__';

export { MAX_SERIES, MAX_PIE_SLICES, OTHER_KEY, X_AXIS_BAND, Y_AXIS_BAND };
