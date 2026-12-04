import type { PaperSettings } from '../model/types';
import { cssPageSize } from '../model/paper';

/**
 * The print stylesheet of a report: the report paginates itself into sheets of the exact paper size, so @page carries
 * only the size with margin 0. The renderer prints with preferCssPageSize, margins 0 and printBackground; nothing
 * external is loaded.
 */
export const pageCss = (paper: PaperSettings): string => `
@page { size: ${cssPageSize(paper)}; margin: 0; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  .rp-screen-only { display: none !important; }
  .rp-pages { gap: 0 !important; padding: 0 !important; background: none !important; }
  .rp-page-frame { transform: none !important; width: auto !important; height: auto !important; margin: 0 !important; }
  .rp-page { box-shadow: none !important; margin: 0 !important; break-after: page; break-inside: avoid; }
  .rp-page:last-child { break-after: auto; }
  * { animation: none !important; transition: none !important; }
}
`;
