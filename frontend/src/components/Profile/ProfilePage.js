import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { Building2, Eye, Languages, ShieldCheck, UserCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import McpGrants from '../Mcp/McpGrants';

const PersonalModuleSections = React.lazy(() => import('../system/messaging/PersonalModuleSections'));

/**
 * The account as the server sees it, read-only: it asks /api/auth/me because right after sign-in the AuthContext user
 * lacks the tenant. Changing the password is a write with its own rules and does not belong on this page.
 */

/** The five states of {@code TenantContextService.DataAccess}, each in a sentence. */
const accessSentence = (access, t) => {
  switch (access) {
    case 'ALL':
      return t('profile.access.all',
        'You are an administrator. Your view is not restricted to a tenant - '
        + 'you see the data of all of them.');
    case 'SUBTREE':
      return t('profile.access.subtree',
        'You see the data of your own tenant and of every tenant below it.');
    // The two states that mean "nothing at all" already have their sentence:
    // TenantNotice says it on every page, and saying it differently here would
    // read like a second, different problem.
    case 'NO_TENANT_ASSIGNED':
      return t('tenantAccess.noneAssigned',
        'No tenant is assigned to your account, so no data can be shown. '
        + 'Please ask your administration to assign one.');
    case 'NO_DATA_ID':
      return t('tenantAccess.withoutDataId',
        'Your tenant has no data ID configured, so no data can be shown. '
        + 'Please ask your administration to complete the tenant setup.');
    default:
      // NOT_SIGNED_IN cannot happen behind a sign-in, and an unknown value
      // means the server knows a state this page does not. Inventing a
      // reassuring sentence for either would be the worse answer.
      return t('profile.access.unknown',
        'Your data access could not be determined. Please ask your administration.');
  }
};

/** The language in its own name ("español", not "Spanish"), with the code as fallback. */
const languageName = (code) => {
  if (!code) return null;
  const base = String(code).split('-')[0];
  try {
    return new Intl.DisplayNames([base], { type: 'language' }).of(base) || base.toUpperCase();
  } catch (ignored) {
    return base.toUpperCase();
  }
};

/** One labelled line. The label carries the icon, the value carries the weight. */
const Row = ({ icon, label, children }) => (
  <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-baseline sm:gap-6">
    <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 sm:w-56 sm:flex-shrink-0">
      {icon}
      <span>{label}</span>
    </div>
    <div className="min-w-0 flex-1 text-sm text-gray-900 dark:text-gray-100">{children}</div>
  </div>
);

const ProfilePage = () => {
  const { t, i18n } = useTranslation();
  const { setActiveMenu } = useOutletContext();
  const { user, getApiHeaders, getBackendUrl } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // The page hangs in no menu - nothing in the sidebar may look selected.
    setActiveMenu('');
  }, [setActiveMenu]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(`${getBackendUrl()}/api/auth/me`, {
          method: 'GET',
          headers: getApiHeaders(false)
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const data = await response.json();
        if (!cancelled) setProfile(data);
      } catch (error) {
        console.error('Error loading the profile:', error);
        // The context still holds the last known picture. Showing it beats an
        // empty page, but the user has to know it may be stale.
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [getBackendUrl, getApiHeaders]);

  const shown = profile || user;

  if (loading && !shown) {
    return (
      <div className="text-sm text-gray-500 dark:text-gray-400">
        {t('common.loading', 'Loading…')}
      </div>
    );
  }

  // Roles arrive as ROLE_ADMIN. The prefix is how the server spells authority,
  // not a word anybody says out loud.
  const roles = (shown?.roles || [])
    .map((role) => String(role).replace(/^ROLE_/, ''))
    .filter(Boolean);

  // A tenant of one's own is what the id says. The server answers with the name
  // "master" and no id for a user without one, and printing "master" would tell
  // that user they belong to a tenant that they do not.
  const tenant = shown?.tenant;
  const hasTenant = tenant && tenant.id !== null && tenant.id !== undefined;

  const language = languageName(i18n.language);

  return (
    <div className="w-full max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">
          {t('profile.title', 'Profile')}
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {t('profile.subtitle',
            'Your account as the system sees it. To have anything here changed, '
            + 'please ask your administration.')}
        </p>
      </div>

      {failed && (
        <div
          role="status"
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm
                     text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100"
        >
          {t('profile.stale',
            'The server could not be reached, so this shows the state of your last sign-in.')}
        </div>
      )}

      <div className="card divide-y divide-gray-200 dark:divide-gray-700">
        <Row
          icon={<UserCircle size={16} className="text-gray-500 dark:text-gray-400" />}
          label={t('profile.name', 'Name')}
        >
          <span className="font-medium" data-testid="profile-name">
            {shown?.username || t('profile.unknownName', 'Unknown')}
          </span>
        </Row>

        <Row
          icon={<ShieldCheck size={16} className="text-gray-500 dark:text-gray-400" />}
          label={t('profile.roles', 'Roles')}
        >
          {roles.length > 0 ? (
            <span className="flex flex-wrap gap-2" data-testid="profile-roles">
              {roles.map((role) => (
                <span key={role} className="badge badge-neutral">{role}</span>
              ))}
            </span>
          ) : (
            <span className="text-gray-600 dark:text-gray-400">
              {t('profile.noRoles', 'No role is assigned to your account.')}
            </span>
          )}
        </Row>

        <Row
          icon={<Building2 size={16} className="text-gray-500 dark:text-gray-400" />}
          label={t('profile.tenant', 'Assigned tenant')}
        >
          {hasTenant ? (
            <span className="font-medium" data-testid="profile-tenant">{tenant.name}</span>
          ) : (
            <span className="text-gray-600 dark:text-gray-400" data-testid="profile-tenant">
              {t('profile.noTenant', 'No tenant is assigned to your account.')}
            </span>
          )}
        </Row>

        <Row
          icon={<Languages size={16} className="text-gray-500 dark:text-gray-400" />}
          label={t('profile.language', 'Language')}
        >
          <span data-testid="profile-language">
            {language || t('profile.unknownLanguage', 'Not set')}
          </span>
        </Row>
      </div>

      {/*
        * The sentence that answers "why do I see what I see". It is the reason
        * this page is worth opening at all: everything above is a name, this is
        * an explanation.
        */}
      <div className="card mt-4 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
          <Eye size={16} className="text-gray-500 dark:text-gray-400" />
          {t('profile.accessTitle', 'What you can see')}
        </h2>
        <p className="mt-2 text-sm text-gray-700 dark:text-gray-300" data-testid="profile-access">
          {accessSentence(shown?.tenantAccess, t)}
        </p>
      </div>
      <McpGrants />
      <div className="mt-4">
        <React.Suspense fallback={null}>
          <PersonalModuleSections />
        </React.Suspense>
      </div>
    </div>
  );
};

export default ProfilePage;
