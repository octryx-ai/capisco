import { refreshPageQueries } from './pageParams';

/** The event every data widget (grids, charts, comments) reloads on. */
export const DATA_CHANGED_EVENT = 'appbuilder-data-changed';

/**
 * After something wrote data: grids and widget queries reload (data-changed event) and so do the page's queries. With
 * `again` the same happens once more after that many ms, for a workflow that resumes in the background.
 */
export const refreshPageData = async (source: string, again = 0): Promise<void> => {
  const run = async () => {
    document.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { source } }));
    try {
      await refreshPageQueries();
    } catch {
      /* a failing query shows its own error */
    }
  };
  await run();
  if (again > 0) setTimeout(() => void run(), again);
};
