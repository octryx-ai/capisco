import React from 'react';
import { RefreshCw, UserPlus } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { PageHeader, Segmented } from '../../ui';

/**
 * The header of the user list: title and count, search and the
 * all/active/inactive filter in one row, the actions on the right.
 */
const UserToolbar = ({
  searchTerm,
  onSearchChange,
  filter,
  onFilterChange,
  onRefresh,
  onAddUser,
  count = undefined,
  isLoading = false,
}) => {
  const { translate } = useDynamicTranslation();

  return (
    <PageHeader
      title={translate('componentProps.user.titel', 'User administration')}
      description={translate('componentProps.user.suptitel', 'Manage all user accounts here')}
      count={count}
      search={{
        value: searchTerm,
        // The caller still takes an input event, as it did with its own input.
        onChange: (value) => onSearchChange({ target: { value } }),
        placeholder: translate('componentProps.user.search', 'Search user...'),
      }}
      filters={(
        <Segmented
          ariaLabel={translate('userAdmin.filterLabel', 'Filter users by status')}
          value={filter}
          onChange={(value) => onFilterChange({ target: { value } })}
          options={[
            { value: 'all', label: translate('userAdmin.filter.all', 'All') },
            { value: 'active', label: translate('userAdmin.filter.active', 'Active') },
            { value: 'inactive', label: translate('userAdmin.filter.inactive', 'Inactive') },
          ]}
        />
      )}
    >
      <button type="button" onClick={onRefresh} className="cx-btn" disabled={isLoading}>
        <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
        {translate('refreshbutton', 'Refresh')}
      </button>
      <button type="button" onClick={onAddUser} className="cx-btn cx-btn--primary">
        <UserPlus size={13} />
        {translate('componentProps.user.adduserbutton', 'Add User')}
      </button>
    </PageHeader>
  );
};

export default UserToolbar;
