import React from 'react';
import { ArrowDown, ArrowUp, Columns, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection } from '../../../../components/props';
import type { TableColumnGroup } from '../../types';
import { MAX_TABLE_COLUMNS, getColumnCount } from '../../contentViewTablePresentation';
import { columnLayoutSummary } from '../contentViewTableSummaries';
import type { StyleSectionProps } from './types';

/** Several label/value column pairs side by side, with optional group headings above them. */
export const ColumnLayoutSection: React.FC<StyleSectionProps> = ({ style, onUpdateStyle }) => {
  const { t } = useTranslation();
  const columnCount = getColumnCount(style.columns);
  const groups: TableColumnGroup[] = style.columnGroups || [];
  const usedSpans = groups.reduce((sum, group) => sum + (Number(group.span) || 0), 0);
  const updateGroups = (next: TableColumnGroup[]) => onUpdateStyle({ ...style, columnGroups: next });

  const changeColumnCount = (value: string) => {
    const parsed = parseInt(value, 10);
    const nextCount = Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, MAX_TABLE_COLUMNS) : 1;
    // Carry the group spans along so that no group becomes wider than the table
    const nextGroups = groups.map(group => ({ ...group, span: Math.min(Number(group.span) || 1, nextCount) }));
    onUpdateStyle({ ...style, columns: nextCount, columnGroups: nextGroups });
  };
  const moveGroup = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[index], next[target]] = [next[target], next[index]];
    updateGroups(next);
  };
  const updateGroup = (index: number, updates: Partial<TableColumnGroup>) =>
    updateGroups(groups.map((group, i) => (i === index ? { ...group, ...updates } : group)));

  return (
    <PropSection
      id="cvt.columns"
      icon={<Columns />}
      title={t('props.contentViewTable.columnLayout', { defaultValue: 'Column Layout' })}
      summary={columnLayoutSummary(style, t as any)}
    >
      <PropRow>
        <PropField
          label={t('props.contentViewTable.columnPairs', { defaultValue: 'Column pairs' })}
          hint={t('props.contentViewTable.rowsAreAssignedToAColumn', {
            defaultValue: 'Rows are assigned to a column in the row dialog. Rows without a column stay in column 1.'
          })}
        >
          <input
            type="number"
            min={1}
            max={MAX_TABLE_COLUMNS}
            value={columnCount}
            aria-label={t('props.contentViewTable.columnsLabelValuePairs', { defaultValue: 'Columns (label/value pairs)' })}
            onChange={event => changeColumnCount(event.target.value)}
          />
        </PropField>
        <PropField
          label={t('props.contentViewTable.labelShare', { defaultValue: 'Label share' })}
          unit="%"
          hint={t('props.contentViewTable.shareOfEachLabelValuePair', {
            defaultValue: 'Share of each label/value pair taken by the label. Raise it when long labels wrap.'
          })}
        >
          <input
            type="number"
            min={20}
            max={60}
            step={5}
            value={style.labelColumnPercent ?? 30}
            aria-label={t('props.contentViewTable.labelColumnWidthInPercent', { defaultValue: 'Label column width in percent' })}
            onChange={event => {
              const parsed = parseInt(event.target.value, 10);
              onUpdateStyle({ ...style, labelColumnPercent: Number.isFinite(parsed) ? Math.min(60, Math.max(20, parsed)) : undefined });
            }}
          />
        </PropField>
      </PropRow>

      <div className="apb-list-editor" data-prop-field>
        <div className="apb-prop-field__labelrow">
          <span className="apb-prop-field__label" data-prop-label>
            {t('props.contentViewTable.columnGroups', { defaultValue: 'Column Groups' })}
          </span>
          {groups.length > 0 && (
            <span className="apb-prop-field__hint">
              {t('props.contentViewTable.coverage', { defaultValue: '{{used}} of {{total}} column pairs covered', used: usedSpans, total: columnCount })}
            </span>
          )}
        </div>
        {groups.length === 0 ? (
          <p className="apb-prop-field__hint">
            {t('props.contentViewTable.noGroupsConfiguredNoGroupHeading', { defaultValue: 'No groups configured - no group heading is rendered.' })}
          </p>
        ) : (
          <div className="apb-kv-table">
            <div className="apb-cvt-grouprow apb-kv-table__head" aria-hidden="true">
              <span>{t('props.contentViewTable.groupLabel', { defaultValue: 'Group label' })}</span>
              <span>{t('props.contentViewTable.groupSpan', { defaultValue: 'Pairs' })}</span>
              <span />
            </div>
            {groups.map((group, index) => (
              <div key={`column-group-${index}`} className="apb-cvt-grouprow">
                <input
                  type="text"
                  value={group.label || ''}
                  placeholder={t('props.contentViewTable.groupLabel', { defaultValue: 'Group label' })}
                  aria-label={t('props.contentViewTable.groupLabelN', { defaultValue: 'Group {{n}} label', n: index + 1 })}
                  onChange={event => updateGroup(index, { label: event.target.value })}
                />
                <input
                  type="number"
                  min={1}
                  max={columnCount}
                  value={Number(group.span) || 1}
                  title={t('props.contentViewTable.spanInLabelValueColumnPairs', { defaultValue: 'Span in label/value column pairs' })}
                  aria-label={t('props.contentViewTable.groupSpanN', { defaultValue: 'Group {{n}} span', n: index + 1 })}
                  onChange={event => {
                    const parsed = parseInt(event.target.value, 10);
                    updateGroup(index, { span: Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, columnCount) : 1 });
                  }}
                />
                <span className="apb-cvt-grouprow__actions">
                  <button
                    type="button"
                    className="apb-props-iconbutton"
                    disabled={index === 0}
                    onClick={() => moveGroup(index, -1)}
                    aria-label={t('props.contentViewTable.moveGroupUpN', { defaultValue: 'Move group {{n}} up', n: index + 1 })}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="apb-props-iconbutton"
                    disabled={index === groups.length - 1}
                    onClick={() => moveGroup(index, 1)}
                    aria-label={t('props.contentViewTable.moveGroupDownN', { defaultValue: 'Move group {{n}} down', n: index + 1 })}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="apb-props-iconbutton apb-prop-button--danger"
                    onClick={() => updateGroups(groups.filter((_, i) => i !== index))}
                    aria-label={t('props.contentViewTable.removeGroupN', { defaultValue: 'Remove group {{n}}', n: index + 1 })}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
            ))}
            {usedSpans < columnCount && (
              <p className="apb-prop-field__hint">
                {t('props.contentViewTable.coverageRestShort', { defaultValue: 'Pairs without a group stay without a heading.' })}
              </p>
            )}
          </div>
        )}
        <div className="apb-list-editor__actions">
          <button type="button" className="apb-prop-button" onClick={() => updateGroups([...groups, { label: 'New Group', span: 1 }])}>
            <Plus size={14} aria-hidden="true" /> {t('props.contentViewTable.addGroup', { defaultValue: 'Add Group' })}
          </button>
        </div>
      </div>
    </PropSection>
  );
};
