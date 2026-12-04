import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { useContentTranslation } from '../../../../utils/contentTranslation';

/**
 * Free text in the viewer's language (column setting "translate"): generated reports, questions, facts. Cells of one
 * render are sent to the server as one batch; the original shows until the translation arrives.
 */
export const TranslatedTextRenderer: React.FC<ICellRendererParams> = (props) => {
  const shown = props.valueFormatted ?? props.value;
  const text = shown === undefined || shown === null ? '' : String(shown);
  const [translated] = useContentTranslation([text], text !== '');
  return <span>{translated || text}</span>;
};
