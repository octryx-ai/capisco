import type { parseStyle } from './contentViewTablePresentation';
import type { TableColumnGroup } from './types';
import { readableTextColor } from './contentViewTablePresentation';
import { TableRow } from './types';
import { borderColor } from '../../utils/surface';
import type { StyleRecord } from './ContentViewTableComponent';

interface GetContentViewRowStylesOptions {
  style: ReturnType<typeof parseStyle>;
  labelPercentSet: boolean;
}

export function getContentViewRowStyles({
  style,
  labelPercentSet,
}: GetContentViewRowStylesOptions) {
  const getRowStyle = (row: TableRow, isEven: boolean): StyleRecord => {
    const reason = isEven ? style.rowAlternateBackgroundColor : style.rowBackgroundColor;
    const baseStyle: StyleRecord = {
      backgroundColor: reason,
      // Whoever sets the background sets the text colour: otherwise the text
      // keeps the colour it inherits, and in dark mode light grey text stood on
      // a white ground (contrast 1.13).
      color: readableTextColor(reason)
    };

    if (style.minRowHeight) {
      baseStyle.minHeight = style.minRowHeight;
      baseStyle.height = style.minRowHeight;
    }

    // With a fixed split the cell can no longer grow with its content. Values
    // without spaces - an identifier, a token - would run out of the cell
    // instead of wrapping.
    if (labelPercentSet) {
      baseStyle.overflowWrap = 'anywhere';
    }

    // Add formatting if available
    if (row.formatting) {
      if (row.formatting.textColor) {
        baseStyle.color = row.formatting.textColor;
      }
      
      if (row.formatting.backgroundColor) {
        baseStyle.backgroundColor = row.formatting.backgroundColor;
      }
      
      if (row.formatting.bold) {
        baseStyle.fontWeight = row.formatting.bold ? 'bold' : undefined;
      }
      
      if (row.formatting.italic) {
        baseStyle.fontStyle = row.formatting.italic ? 'italic' : undefined;
      }
      
      if (row.formatting.underline) {
        baseStyle.textDecoration = row.formatting.underline ? 'underline' : undefined;
      }
      
      if (row.formatting.fontSize) {
        baseStyle.fontSize = row.formatting.fontSize;
      }
      
      if (row.formatting.alignment) {
        baseStyle.textAlign = row.formatting.alignment;
      }
      
      if (row.formatting.padding) {
        baseStyle.padding = row.formatting.padding;
      }
    }
    
    return baseStyle;
  };

  return {
    getRowStyle,
  };
}
