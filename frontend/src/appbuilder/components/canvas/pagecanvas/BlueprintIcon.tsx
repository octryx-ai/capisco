import React from 'react';
import { LayoutGrid, Table2, Columns, FileText, Square, BarChart3 } from 'lucide-react';
import type { BlueprintIconKey } from '../../../constants/starterBlueprints';

/** The small icon shown on a page or section blueprint card. */
export const BlueprintIcon: React.FC<{ icon: BlueprintIconKey }> = ({ icon }) => {
  switch (icon) {
    case 'kpi': return <BarChart3 size={14} />;
    case 'table': return <Table2 size={14} />;
    case 'master-detail': return <Columns size={14} />;
    case 'form': return <FileText size={14} />;
    case 'columns-3': return <LayoutGrid size={14} />;
    case 'columns-2': return <Columns size={14} />;
    default: return <Square size={14} />;
  }
};
