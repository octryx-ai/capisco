import { getSystemFilterInput } from './getSystemFilterInput';
import { useSystemFilterTimeRange } from './useSystemFilterTimeRange';
 
import React, { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toSqlExpression } from '../utils/timeExpression';
import { X, Check } from 'lucide-react';
import { FilterTag } from '../shared/types';
import { useMappingItems } from '../../../services/mappingListCache';
import { tenantOptions, useTenants } from '../../../utils/tenants';
import { translate } from '../../../utils/translate';
import { resolveI18n } from '../../../utils/textResolve';
import { usesReferenceChoices } from '../utils/filterPresentation';

interface SystemFilterDialogProps {
  filter: FilterTag;
  onSave: (updatedFilter: FilterTag) => void;
  onCancel: () => void;
  // Rendering references supply choices for categories; numeric measures
  // retain range inputs unless the column explicitly requests choices.
  mappingListId?: string;
  filterInput?: 'auto' | 'value' | 'reference';
  columnConfig?: import('../shared/types').ColumnConfig;
  /**
   * The column carries a tenant id. Then the value list comes from the user's visible subtree - NOT from
   * the data and not from a mapping list.
   */
  tenantColumn?: boolean;
}

export const SystemFilterDialog: React.FC<SystemFilterDialogProps> = ({
  filter,
  onSave,
  onCancel,
  mappingListId,
  filterInput,
  columnConfig,
  tenantColumn
}) => {
  const { t, i18n } = useTranslation();
  const controlId = useId();
  const listItems = useMappingItems(mappingListId ? String(mappingListId) : '');
  useTenants(!!tenantColumn);
  // A tenant column beats the mapping list: the register is the visibility
  // boundary, whereas a mapping list is the same for every user.
  const mappingItems = tenantColumn
    ? tenantOptions().map(o => ({ sourceValue: o.value, displayValue: o.label }))
    : listItems;
  // Alias of the filter/column for every rendering inside the dialog
  const columnDisplay = resolveI18n(filter.columnDisplayName || filter.column, t);
  const choiceFilter = usesReferenceChoices({...columnConfig,mappingListId,filterInput},filter.type) || !!tenantColumn || filter.type === 'boolean';
  const numericFilter = !choiceFilter && filter.type === 'number';
  const [operator, setOperator] = useState(filter.operator || (choiceFilter || numericFilter ? 'equals' : 'contains'));
  const [value, setValue] = useState(filter.value);
  // A shared format profile can arrive after the dialog is already open.
  useEffect(() => {
    if (choiceFilter && !['equals', 'not_equals'].includes(operator)
      || numericFilter && !['equals','not_equals','greater_than','less_than','between'].includes(operator)) setOperator('equals');
  }, [choiceFilter, numericFilter, operator]);
  
  const {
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
  } = useSystemFilterTimeRange({
    filter,
  });

  const finiteNumber = (n: unknown) => n !== '' && n != null && Number.isFinite(Number(n));
  const validNumeric = !numericFilter || (operator === 'between'
    ? finiteNumber(value?.from) && finiteNumber(value?.to) && Number(value.from) <= Number(value.to)
    : finiteNumber(value));

  const handleSave = () => {
    if (numericFilter && !validNumeric) return;
    let finalValue = numericFilter ? operator === 'between'
      ? {from:Number(value?.from),to:Number(value?.to)} : Number(value) : value;
    let finalOperator = operator;
    
    // For timestamp filters, save the relative configuration instead of calculated values
    if (filter.type === 'timestamp' || filter.type === 'date' || filter.type === 'datetime') {
      // Store the relative configuration for dynamic calculation
      finalValue = {
        type: 'relative',
        from: {
          ...fromAnchor,
          type: fromType,
          amount: fromAmount,
          unit: fromUnit,
          // For 'Fixed' the instant sits in the input field. Without it here
          // it was missing from the configuration and the generated condition
          // ended literally in "undefined" - the database then reported
          // 'column "undefined" does not exist'.
          value: typeof (value as any)?.from === 'string' ? (value as any).from : fromAnchor.value ?? null
        },
        to: {
          ...toAnchor,
          type: toType,
          amount: toAmount,
          unit: toUnit,
          value: typeof (value as any)?.to === 'string' ? (value as any).to : toAnchor.value ?? null
        }
      };
      finalOperator = 'between';
      
      // For label display, show SQL expressions instead of calculated dates
      const fromSql = toSqlExpression(finalValue.from);
      const toSql = toSqlExpression(finalValue.to);
      const displayLabel = `${columnDisplay}: ${fromSql} <> ${toSql}`;
      
      const updatedFilter: FilterTag = {
        ...filter,
        operator: finalOperator,
        value: finalValue, // Store relative config
        filterType: getFilterTypeFromOperator(finalOperator),
        label: displayLabel // But show calculated label
      };
      onSave(updatedFilter);
      return;
    }
    
    const updatedFilter: FilterTag = {
      ...filter,
      operator: finalOperator,
      value: finalValue,
      filterType: getFilterTypeFromOperator(finalOperator),
      label: createFilterLabel(columnDisplay, finalOperator, finalValue)
    };
    onSave(updatedFilter);
  };

  const getFilterTypeFromOperator = (op: string): string => {
    switch (op) {
      case 'between': return 'inRange';
      case 'contains': return 'contains';
      case 'equals': return 'equals';
      case 'not_equals': return 'notEqual';
      case 'less_than': return 'lessThan';
      case 'greater_than': return 'greaterThan';
      default: return 'contains';
    }
  };

  const createFilterLabel = (column: string, op: string, val: any): string => {
    if (op === 'between' && numericFilter && val?.from != null && val?.to != null) return `${column}: ${val.from} – ${val.to}`;
    if (op === 'between' && typeof val === 'object' && val.from && val.to) {
      const fromDate = new Date(val.from).toLocaleDateString(i18n?.resolvedLanguage || i18n?.language);
      const toDate = new Date(val.to).toLocaleDateString(i18n?.resolvedLanguage || i18n?.language);
      return `${column}: ${fromDate} - ${toDate}`;
    } else if (val !== null && val !== undefined && val !== '') {
      const opSymbol = op === 'contains' ? '∋' : 
                      op === 'equals' ? '=' :
                      op === 'not_equals' ? '≠' :
                      op === 'greater_than' ? '>' : 
                      op === 'less_than' ? '<' : op;
      return `${column} ${opSymbol} "${val}"`;
    } else {
      return `${column} ${translate('widget.emptyParen', '(empty)')}`;
    }
  };

  const {
    renderValueInput,
  } = getSystemFilterInput({
    choiceFilter,
    t,
    operator,
    setOperator,
    columnDisplay,
    value,
    setValue,
    filter,
    mappingListId,
    tenantColumn,
    mappingItems,
    controlId,
    fromType,
    setFromType,
    fromAnchor,
    setFromAnchor,
    fromAmount,
    setFromAmount,
    fromUnit,
    setFromUnit,
    toType,
    setToType,
    toAnchor,
    setToAnchor,
    toAmount,
    setToAmount,
    toUnit,
    setToUnit,
    finiteNumber,
  });

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${controlId}-title`} style={{
        color: 'var(--apb-text)',
        backgroundColor: 'var(--apb-surface)',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius)',
        padding: '24px',
        minWidth: '400px',
        maxWidth: '600px',
        boxShadow: 'var(--apb-shadow-float)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          {/*
           * The colour MUST be set here. The dialog paints its own surface, so the house rule applies:
           * whoever sets the background sets the text colour too.
           */}
          <h3 id={`${controlId}-title`} style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--apb-heading)' }}>
            {t('filter.systemFilterFor', { defaultValue: 'System filter for {{column}}', column: columnDisplay })}
          </h3>
          <button
            aria-label={t('common.close', { defaultValue: 'Close' })}
            onClick={onCancel}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--apb-muted)',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {renderValueInput()}

        <div style={{ display: 'flex', gap: '8px', marginTop: '24px', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              color: 'var(--apb-text)',
              backgroundColor: 'var(--apb-surface-sunken)',
              cursor: 'pointer'
            }}
          >
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          {/*
            The theme's "ok" fill; the text colour comes from --cs-on-ok, which
            picks white or dark by contrast for the current mode (the earlier
            fixed white on green stayed below 4.5:1 in one of the two modes).
          */}
          <button
            onClick={handleSave}
            disabled={!validNumeric || choiceFilter && (value === null || value === undefined || value === '')}
            style={{
              padding: '8px 16px',
              border: '1px solid var(--cs-ok)',
              borderRadius: 'var(--apb-radius-sm)',
              backgroundColor: 'var(--cs-ok)',
              color: 'var(--cs-on-ok, #fff)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <Check size={16} />
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
