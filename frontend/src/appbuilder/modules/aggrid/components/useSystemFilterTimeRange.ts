import { useState } from 'react';
import { TimeConfig } from '../utils/timeExpression';
import { FilterTag } from '../shared/types';

interface UseSystemFilterTimeRangeOptions {
  filter: FilterTag;
}

export function useSystemFilterTimeRange({
  filter,
}: UseSystemFilterTimeRangeOptions) {
  // Initialize timestamp filter states from existing filter configuration
  const initializeTimestampStates = () => {
    if ((filter.type === 'timestamp' || filter.type === 'date' || filter.type === 'datetime') 
        && typeof filter.value === 'object' && filter.value?.type === 'relative') {
      
      const fromConfig = filter.value.from;
      const toConfig = filter.value.to;
      
      return {
        fromType: fromConfig?.type || 'Fixed',
        toType: toConfig?.type || 'Fixed', 
        fromAmount: fromConfig?.amount || 6,
        fromUnit: fromConfig?.unit || 'months',
        toAmount: toConfig?.amount || 0,
        toUnit: toConfig?.unit || 'seconds'
      };
    }
    
    // Default values for new filters
    return {
      fromType: 'Fixed',
      toType: 'Fixed',
      fromAmount: 6,
      fromUnit: 'months',
      toAmount: 0,
      toUnit: 'seconds'
    };
  };
  
  const initialStates = initializeTimestampStates();
  const [fromType, setFromType] = useState(initialStates.fromType);
  const [toType, setToType] = useState(initialStates.toType);
  const [fromAmount, setFromAmount] = useState(initialStates.fromAmount);
  const [fromUnit, setFromUnit] = useState(initialStates.fromUnit);
  const [toAmount, setToAmount] = useState(initialStates.toAmount);
  const [toUnit, setToUnit] = useState(initialStates.toUnit);
  const [fromAnchor, setFromAnchor] = useState<TimeConfig>(() => filter.value?.from || {});
  const [toAnchor, setToAnchor] = useState<TimeConfig>(() => filter.value?.to || {});

  return {
    fromType,
    fromUnit,
    fromAmount,
    toType,
    toUnit,
    toAmount,
    fromAnchor,
    toAnchor,
    setFromType,
    setFromAnchor,
    setFromAmount,
    setFromUnit,
    setToType,
    setToAnchor,
    setToAmount,
    setToUnit,
  };
}
