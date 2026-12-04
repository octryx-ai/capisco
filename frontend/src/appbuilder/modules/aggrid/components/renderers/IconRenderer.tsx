import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { 
  Check, 
  X, 
  AlertTriangle, 
  AlertCircle, 
  Info, 
  MapPin, 
  FileCheck 
} from 'lucide-react';

export const IconRenderer: React.FC<ICellRendererParams> = (props) => {
  const { value } = props;
  if (value === undefined || value === null) return <span>-</span>;
  
  // Map values to appropriate icons
  const valueStr = value.toString().toLowerCase();
  let icon;
  
  switch (valueStr) {
    case 'true':
    case 'yes':
    case 'active':
    case '1':
      icon = <Check size={16} color="#1c7a52" />;
      break;
    case 'false':
    case 'no':
    case 'inactive':
    case '0':
      icon = <X size={16} color="#c02f2f" />;
      break;
    case 'warning':
      icon = <AlertTriangle size={16} color="#a2670f" />;
      break;
    case 'error':
    case 'critical':
      icon = <AlertCircle size={16} color="#c02f2f" />;
      break;
    case 'info':
      icon = <Info size={16} color="#2f5ba8" />;
      break;
    case 'location':
      icon = <MapPin size={16} color="#6366f1" />;
      break;
    case 'success':
      icon = <FileCheck size={16} color="#1c7a52" />;
      break;
    default:
      return <span>{value}</span>;
  }
  
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      {icon}
      <span style={{ marginLeft: '4px' }}>{value}</span>
    </div>
  );
};