/**
 * Why a tenant was not deleted, in the user's language. The server names the referencing tables and row counts;
 * the sentence is built here, where the language is known.
 */
export const tenantDeleteErrorText = async (response, translate) => {
  let body = null;
  try {
    body = await response.json();
  } catch {
    // No body: only the status is left to report.
  }
  if (body && body.error === 'tenant.stillInUse') {
    // One literal key per table, so the seed check can follow them.
    const names = {
      app_groups: translate('componentTenant.tenant.reference.app_groups', 'groups'),
      app_users: translate('componentTenant.tenant.reference.app_users', 'users'),
      notifications: translate('componentTenant.tenant.reference.notifications', 'notifications'),
      listmanager_list_availability: translate('componentTenant.tenant.reference.listmanager_list_availability', 'list releases'),
      listmanager_list_definitions: translate('componentTenant.tenant.reference.listmanager_list_definitions', 'list definitions'),
      listmanager_list_entries: translate('componentTenant.tenant.reference.listmanager_list_entries', 'list entries'),
    };
    const parts = Object.entries(body.references || {}).map(([table, count]) =>
      `${names[table] || table}: ${count}`);
    return translate('componentTenant.tenant.stillInUse',
      'Still in use by {references}. Remove or reassign those first.')
      .replace('{references}', parts.join(', '));
  }
  if (body && body.error === 'tenant.deleteFailed') {
    return translate('componentTenant.tenant.deleteFailed',
      'The tenant could not be deleted. The reason is in the server log.');
  }
  return `HTTP error! status: ${response.status}`;
};
