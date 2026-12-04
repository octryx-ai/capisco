import type { MappingItemDto } from '../../../services/MappingListService';
import type { TFunction } from 'i18next';
import React from 'react';
import { TimeConfig } from '../utils/timeExpression';
import { PageTimestampFields } from './PageTimestampFields';
import { FilterTag } from '../shared/types';
import { referenceFilterLabel } from '../utils/filterPresentation';

interface GetSystemFilterInputOptions {
  choiceFilter: boolean;
  t: TFunction<'translation', undefined>;
  operator: string;
  setOperator: React.Dispatch<React.SetStateAction<string>>;
  columnDisplay: string;
  value: any;
  setValue: React.Dispatch<any>;
  filter: FilterTag;
  mappingListId: string;
  tenantColumn: boolean;
  mappingItems: MappingItemDto[] | { sourceValue: string; displayValue: string }[];
  controlId: string;
  fromType: any;
  setFromType: React.Dispatch<any>;
  fromAnchor: TimeConfig;
  setFromAnchor: React.Dispatch<React.SetStateAction<TimeConfig>>;
  fromAmount: any;
  setFromAmount: React.Dispatch<any>;
  fromUnit: any;
  setFromUnit: React.Dispatch<any>;
  toType: any;
  setToType: React.Dispatch<any>;
  toAnchor: TimeConfig;
  setToAnchor: React.Dispatch<React.SetStateAction<TimeConfig>>;
  toAmount: any;
  setToAmount: React.Dispatch<any>;
  toUnit: any;
  setToUnit: React.Dispatch<any>;
  finiteNumber: (n: unknown) => boolean;
}

export function getSystemFilterInput({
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
  finiteNumber
}: GetSystemFilterInputOptions) {
  const renderValueInput = () => {
    // A mapping list exists: offer the mapped values (displayed as in the
    // column, the source value is stored) instead of raw input.
    if (choiceFilter) {
      return (
        <div style={{ marginTop: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            {[
              ['equals', t('filter.op.is', { defaultValue: 'Is' })],
              ['not_equals', t('filter.op.isNot', { defaultValue: 'Is not' })]
            ].map(([op, label]) => (
              <label key={op}>
                <input type="radio" name="operator" value={op} checked={operator === op} onChange={e => setOperator(e.target.value)} />
                <span style={{ marginLeft: '4px' }}>{label}</span>
              </label>
            ))}
          </div>
          <select
            aria-label={columnDisplay}
            value={value != null ? String(value) : ''}
            onChange={e =>
              setValue(filter.type === 'boolean' && !mappingListId && !tenantColumn ? (e.target.value === '' ? '' : e.target.value === 'true') : e.target.value)
            }
            style={{
              padding: '8px',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              width: '100%',
              color: 'var(--apb-text)',
              backgroundColor: 'var(--apb-surface-sunken)'
            }}
          >
            <option value="">{t('filter.selectValue', { defaultValue: 'Select value…' })}</option>
            {filter.type === 'boolean' && !mappingListId && !tenantColumn && (
              <>
                <option value="true">{t('props.common.yes', { defaultValue: 'Yes' })}</option>
                <option value="false">{t('props.common.no', { defaultValue: 'No' })}</option>
              </>
            )}
            {mappingItems.map((item: any) => (
              <option key={String(item.sourceValue)} value={String(item.sourceValue)}>
                {referenceFilterLabel(item, t)}
              </option>
            ))}
          </select>
        </div>
      );
    }

    // Timestamp/date filter UI (extended form)
    if (filter.type === 'timestamp' || filter.type === 'date' || filter.type === 'datetime') {
      const currentValue = typeof value === 'object' ? value : { from: '', to: '' };

      return (
        <div style={{ marginTop: '16px' }}>
          <div style={{ display: 'flex', gap: '24px' }}>
            {/* FROM Section */}
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 500, color: 'var(--apb-heading)' }}>
                {t('filter.from', { defaultValue: 'From' })}
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                {['Fixed', 'Last', 'Next', 'Now', 'Yesterday', 'Today', 'Tomorrow', 'PageTimestamp'].map(option => (
                  <label key={`from-${option}`} style={{ display: 'flex', alignItems: 'center' }}>
                    <input
                      type="radio"
                      name={`${controlId}-fromType`}
                      value={option}
                      checked={fromType === option}
                      onChange={e => setFromType(e.target.value)}
                    />
                    <span style={{ marginLeft: '8px' }}>
                      {option === 'PageTimestamp' ? t('filter.pageTimestamp') : t(`filter.time.${option.toLowerCase()}`, { defaultValue: option })}
                    </span>
                  </label>
                ))}
              </div>

              {fromType === 'PageTimestamp' && (
                <PageTimestampFields config={fromAnchor} onChange={patch => setFromAnchor(current => ({ ...current, ...patch }))} />
              )}
              {fromType === 'Fixed' && (
                <input
                  type="datetime-local"
                  placeholder="yyyy-MM-dd HH:mm:ss"
                  value={(() => {
                    return typeof currentValue.from === 'string'
                      ? currentValue.from
                      : String(fromAnchor.value || '')
                          .replace(/^'|'$/g, '')
                          .replace(' ', 'T');
                  })()}
                  onChange={e => setValue({ ...currentValue, from: e.target.value })}
                  style={{
                    padding: '6px',
                    border: '1px solid var(--apb-border)',
                    borderRadius: 'var(--apb-radius-sm)',
                    width: '100%',
                    color: 'var(--apb-text)',
                    backgroundColor: 'var(--apb-surface-sunken)'
                  }}
                />
              )}

              {(fromType === 'Last' || fromType === 'Next') && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="number"
                    value={fromAmount}
                    onChange={e => setFromAmount(Number(e.target.value))}
                    style={{
                      padding: '6px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      width: '60px',
                      color: 'var(--apb-text)',
                      backgroundColor: 'var(--apb-surface-sunken)'
                    }}
                  />
                  <select
                    aria-label={t('filter.fromUnit', { defaultValue: 'From: time unit' })}
                    value={fromUnit}
                    onChange={e => setFromUnit(e.target.value)}
                    style={{
                      padding: '6px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      color: 'var(--apb-text)',
                      backgroundColor: 'var(--apb-surface-sunken)'
                    }}
                  >
                    {['seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years'].map(unit => (
                      <option key={unit} value={unit}>
                        {t(`filter.unit.${unit}`, { defaultValue: unit })}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* TO Section */}
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 500, color: 'var(--apb-heading)' }}>{t('filter.to', { defaultValue: 'To' })}</h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                {['Fixed', 'Last', 'Next', 'Now', 'Yesterday', 'Today', 'Tomorrow', 'PageTimestamp'].map(option => (
                  <label key={`to-${option}`} style={{ display: 'flex', alignItems: 'center' }}>
                    <input type="radio" name={`${controlId}-toType`} value={option} checked={toType === option} onChange={e => setToType(e.target.value)} />
                    <span style={{ marginLeft: '8px' }}>
                      {option === 'PageTimestamp' ? t('filter.pageTimestamp') : t(`filter.time.${option.toLowerCase()}`, { defaultValue: option })}
                    </span>
                  </label>
                ))}
              </div>

              {toType === 'PageTimestamp' && <PageTimestampFields config={toAnchor} onChange={patch => setToAnchor(current => ({ ...current, ...patch }))} />}
              {toType === 'Fixed' && (
                <input
                  type="datetime-local"
                  placeholder="yyyy-MM-dd HH:mm:ss"
                  value={(() => {
                    return typeof currentValue.to === 'string'
                      ? currentValue.to
                      : String(toAnchor.value || '')
                          .replace(/^'|'$/g, '')
                          .replace(' ', 'T');
                  })()}
                  onChange={e => setValue({ ...currentValue, to: e.target.value })}
                  style={{
                    padding: '6px',
                    border: '1px solid var(--apb-border)',
                    borderRadius: 'var(--apb-radius-sm)',
                    width: '100%',
                    color: 'var(--apb-text)',
                    backgroundColor: 'var(--apb-surface-sunken)'
                  }}
                />
              )}

              {(toType === 'Last' || toType === 'Next') && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="number"
                    value={toAmount}
                    onChange={e => setToAmount(Number(e.target.value))}
                    style={{
                      padding: '6px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      width: '60px',
                      color: 'var(--apb-text)',
                      backgroundColor: 'var(--apb-surface-sunken)'
                    }}
                  />
                  <select
                    aria-label={t('filter.toUnit', { defaultValue: 'To: time unit' })}
                    value={toUnit}
                    onChange={e => setToUnit(e.target.value)}
                    style={{
                      padding: '6px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      color: 'var(--apb-text)',
                      backgroundColor: 'var(--apb-surface-sunken)'
                    }}
                  >
                    {['seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years'].map(unit => (
                      <option key={unit} value={unit}>
                        {t(`filter.unit.${unit}`, { defaultValue: unit })}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // String Filter UI
    if (filter.type === 'string') {
      return (
        <div style={{ marginTop: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <label>
              <input type="radio" name="operator" value="contains" checked={operator === 'contains'} onChange={e => setOperator(e.target.value)} />
              <span style={{ marginLeft: '4px' }}>{t('filter.op.contains', { defaultValue: 'Contains' })}</span>
            </label>
            <label>
              <input type="radio" name="operator" value="equals" checked={operator === 'equals'} onChange={e => setOperator(e.target.value)} />
              <span style={{ marginLeft: '4px' }}>{t('filter.op.equals', { defaultValue: 'Equals' })}</span>
            </label>
          </div>

          <input
            type="text"
            value={typeof value === 'string' ? value : ''}
            onChange={e => setValue(e.target.value)}
            placeholder={t('filter.enterText', { defaultValue: 'Enter text...' })}
            style={{
              padding: '8px',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              width: '100%',
              color: 'var(--apb-text)',
              backgroundColor: 'var(--apb-surface-sunken)'
            }}
          />
        </div>
      );
    }

    // Numeric input remains numeric even when cells have a visual reference list.
    const numericInput = (side?: 'from' | 'to') => (
      <input
        type="number"
        step="any"
        aria-label={side ? (side === 'from' ? t('filter.from', { defaultValue: 'From' }) : t('filter.to', { defaultValue: 'To' })) : columnDisplay}
        value={(side ? value?.[side] : value) ?? ''}
        onChange={e => {
          const next = e.target.value === '' ? '' : Number(e.target.value);
          setValue(side ? { ...value, [side]: next } : next);
        }}
        style={{
          padding: 8,
          border: '1px solid var(--apb-border)',
          borderRadius: 'var(--apb-radius-sm)',
          width: '100%',
          color: 'var(--apb-text)',
          backgroundColor: 'var(--apb-surface-sunken)'
        }}
      />
    );
    return (
      <div style={{ marginTop: 16, display: 'grid', gap: 12 }}>
        <label>
          {t('props.common.operator', { defaultValue: 'Operator' })}
          <select
            aria-label={t('props.common.operator', { defaultValue: 'Operator' })}
            value={operator}
            onChange={e => {
              const op = e.target.value;
              if (op === 'between' && operator !== 'between') setValue({ from: value, to: '' });
              else if (operator === 'between') setValue(value?.from ?? '');
              setOperator(op);
            }}
            style={{
              padding: 8,
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              width: '100%',
              color: 'var(--apb-text)',
              backgroundColor: 'var(--apb-surface-sunken)'
            }}
          >
            {[
              ['equals', t('filter.op.equals', { defaultValue: 'Equals' })],
              ['not_equals', t('filter.op.isNot', { defaultValue: 'Is not' })],
              ['greater_than', t('filter.op.greaterThan', { defaultValue: 'Greater than' })],
              ['less_than', t('filter.op.lessThan', { defaultValue: 'Less than' })],
              ['between', t('filter.op.between', { defaultValue: 'Between' })]
            ].map(([op, label]) => (
              <option key={op} value={op}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {operator === 'between' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label>
              {t('filter.from', { defaultValue: 'From' })}
              {numericInput('from')}
            </label>
            <label>
              {t('filter.to', { defaultValue: 'To' })}
              {numericInput('to')}
            </label>
          </div>
        ) : (
          numericInput()
        )}
        {operator === 'between' && finiteNumber(value?.from) && finiteNumber(value?.to) && Number(value.from) > Number(value.to) && (
          <p role="alert" style={{ margin: 0, color: 'var(--apb-danger)' }}>
            {t('filter.invalidNumberRange', { defaultValue: 'From must not exceed To.' })}
          </p>
        )}
      </div>
    );
  };

  return {
    renderValueInput
  };
}
