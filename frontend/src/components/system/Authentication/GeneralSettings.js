import React from 'react';
import { Notice, SettingsRow, SettingsSection, Switch } from '../../ui/SettingsSection';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const GeneralSettings = ({ settings, onSettingChange }) => {
  const { translate } = useDynamicTranslation();

  // Helper to find a setting object by key
  const findSetting = key => settings.find(s => s.key === key);

  // Get setting value by key with default value
  const getSettingValue = (key, defaultValue = '') => {
    const setting = findSetting(key);
    // Return the value if found, otherwise the default
    return setting ? setting.value : defaultValue;
  };

  // Convert string to boolean, handling potential null/undefined from findSetting
  const getBooleanValue = (key, defaultValue = false) => {
    const setting = findSetting(key);
    return setting ? setting.value === 'true' : defaultValue;
  };

  // Convert string to number, handling potential null/undefined and NaN
  const getNumberValue = (key, defaultValue = 0) => {
    const setting = findSetting(key);
    if (!setting || setting.value === null || setting.value === undefined) {
      return defaultValue;
    }
    const value = parseInt(setting.value, 10);
    return isNaN(value) ? defaultValue : value;
  };

  // Generic handlers
  const handleBooleanChange = (key, value) => {
    onSettingChange(key, value ? 'true' : 'false');
  };

  const handleNumberChange = (key, event) => {
    const value = event.target.value;
    // Allow empty string or positive integers
    if (value === '' || /^\d+$/.test(value)) {
      onSettingChange(key, value);
    }
  };

  const tr = translate;
  const numberField = (key, min, max, fallback, unit) => (
    <>
      <input
        type="number"
        id={key}
        name={key}
        min={min}
        max={max}
        value={getSettingValue(key, fallback)}
        onChange={e => handleNumberChange(key, e)}
        className="cx-input cx-input--num"
      />
      {unit && <span className="cx-unit">{unit}</span>}
    </>
  );
  const minutes = tr('adminSettings.unit.minutes', 'minutes');
  const localOn = getBooleanValue('local_auth_enabled', true);
  const oauthOn = getBooleanValue('oauth_enabled', false);

  return (
    <div>
      <SettingsSection
        title={tr('componentProps.authsetting.general.authMethods.title', 'Authentication Methods')}
        help={tr('authenticationSettings.methodsHelp', 'Which ways of signing in are offered on the login page.')}
      >
        <SettingsRow
          label={tr('componentProps.authsetting.general.authMethods.local.title', 'Local Authentication')}
          help={tr('componentProps.authsetting.general.authMethods.local.description', 'Enable username/password authentication')}
        >
          <Switch
            checked={localOn}
            onChange={value => handleBooleanChange('local_auth_enabled', value)}
            label={tr('componentProps.authsetting.general.authMethods.local.title', 'Local Authentication')}
          />
        </SettingsRow>
        <SettingsRow
          label={tr('componentProps.authsetting.general.authMethods.oauth.title', 'Single Sign-On (OAuth)')}
          help={tr('componentProps.authsetting.general.authMethods.oauth.description', 'Enable OAuth provider (see OAuth Tab)')}
        >
          <Switch
            checked={oauthOn}
            onChange={value => handleBooleanChange('oauth_enabled', value)}
            label={tr('componentProps.authsetting.general.authMethods.oauth.title', 'OAuth')}
          />
        </SettingsRow>
        <SettingsRow
          label={tr('componentProps.authsetting.general.authMethods.registration.title', 'Account registration endpoint')}
          help={tr(
            'componentProps.authsetting.general.authMethods.registration.description',
            'Allows administrators to create accounts through /api/auth/register. Off by default; the user administration works without it.'
          )}
        >
          <Switch
            checked={getBooleanValue('registration_enabled', false)}
            onChange={value => handleBooleanChange('registration_enabled', value)}
            label={tr('componentProps.authsetting.general.authMethods.registration.title', 'Account registration endpoint')}
          />
        </SettingsRow>
        {!localOn && !oauthOn && (
          <div style={{ padding: '0 0 10px' }}>
            <Notice tone="warn">
              {tr('componentProps.authsetting.general.authMethods.noMethodWarning', 'Warning: No authentication method is activated. Users cannot log in.')}
            </Notice>
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title={tr('componentProps.authsetting.general.security.title', 'Security Settings')}
        help={tr('authenticationSettings.securityHelp', 'What happens after repeated failed logins.')}
      >
        <SettingsRow
          htmlFor="max_login_attempts"
          label={tr('componentProps.authsetting.general.security.maxLoginAttempts', 'Maximum login attempts')}
          help={tr(
            'componentProps.authsetting.general.security.maxLoginAttemptsDescription',
            'Number of failed login attempts before the account is blocked (1-10).'
          )}
        >
          {numberField('max_login_attempts', 1, 10, '5')}
        </SettingsRow>
        <SettingsRow
          htmlFor="account_lockout_time"
          label={tr('componentProps.authsetting.general.security.accountLockoutTime', 'Account lockout time (minutes)')}
          help={tr(
            'componentProps.authsetting.general.security.accountLockoutTimeDescription',
            'Time in minutes for which an account remains locked after too many failed login attempts (1-1440).'
          )}
        >
          {numberField('account_lockout_time', 1, 1440, '15', minutes)}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={tr('componentProps.authsetting.general.jwt.title', 'JWT Settings')}
        help={tr('authenticationSettings.jwtHelp', 'Validity of the tokens issued at login.')}
      >
        <SettingsRow
          htmlFor="jwt_expiration"
          label={tr('componentProps.authsetting.general.jwt.expiration', 'JWT Token validity (minutes)')}
          help={tr('componentProps.authsetting.general.jwt.expirationDescription', 'Validity period of a JWT token in minutes (5-43200).')}
        >
          {numberField('jwt_expiration', 5, 43200, '480', minutes)}
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

export default GeneralSettings;
