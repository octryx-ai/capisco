/** Recurring-value columns per statement, kept across remounts (see recurringColumns below). */
const RECURRING_COLUMNS = new Map<string, ReadonlySet<string>>();
const NO_COLUMNS: ReadonlySet<string> = new Set();

export { RECURRING_COLUMNS, NO_COLUMNS };
