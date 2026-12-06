import React from 'react';
import { useTranslation } from 'react-i18next';
import { Inbox, FilterX, PenLine } from 'lucide-react';
import { EmptyState, Button } from '../../../../components/ui';

/**
 * What an empty table says. AG Grid's own answer is "No Rows To Show", which tells the reader what they can
 * already see and neither why nor what to do about it.
 */
export interface NoRowsProps {
  /** Set when at least one filter is narrowing the result. */
  filtered?: boolean;
  /** Removes every filter. Only offered when there is one to remove. */
  onClearFilters?: () => void;
  /** Required inputs of the query that are still empty: it has not run yet. */
  needsInput?: string[];
}

export const NoRows: React.FC<NoRowsProps> = ({ filtered, onClearFilters, needsInput }) => {
  const { t } = useTranslation();
  if (needsInput && needsInput.length > 0) {
    return (
      <EmptyState
        icon={PenLine}
        title={t('pageQuery.needsInput', { defaultValue: 'Needs input' })}
        description={t('pageQuery.needsInputHint', { defaultValue: 'Fill in {{fields}} to load the data.', fields: needsInput.join(', ') })}
      />
    );
  }
  if (filtered) {
    return (
      <EmptyState
        icon={FilterX}
        title={t('table.noMatch', { defaultValue: 'No row matches the filter' })}
        description={t('table.noMatchHint', {
          defaultValue: 'The data is there; the filters currently in force exclude all of it.'
        })}
      >
        {onClearFilters && (
          <Button onClick={onClearFilters}>
            {t('table.clearFilters', { defaultValue: 'Clear filters' })}
          </Button>
        )}
      </EmptyState>
    );
  }
  return (
    <EmptyState
      icon={Inbox}
      title={t('table.noData', { defaultValue: 'No data' })}
      description={t('table.noDataHint', {
        defaultValue: 'The query ran and returned nothing. That is an answer too.'
      })}
    />
  );
};

export default NoRows;
