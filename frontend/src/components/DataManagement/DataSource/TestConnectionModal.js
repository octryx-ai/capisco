import React, { useState } from 'react';
import { escapeHtml, sanitizeHtml } from '../../../appbuilder/utils/safeHtml';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Database, Loader2, Eye, EyeOff } from 'lucide-react';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog, CxField } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';

const TestConnectionModal = ({ isOpen, onClose, dataSource }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();

  // State setup
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [useStoredPassword, setUseStoredPassword] = useState(true);

  // Handler for test connection
  const handleTestConnection = async () => {
    setIsLoading(true);
    setError(null);
    setTestResult(null);

    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/datasources/${dataSource.id}/test-connection`,
        // Only send password if not using stored password
        useStoredPassword ? { useStoredCredentials: true } : { password },
        { headers: getApiHeaders() }
      );

      setTestResult(response.data);

      if (response.data.success) {
        toast.success(translate('componentProps.datasource.test.success', 'Connection test successful!'));
      } else {
        toast.error(translate('componentProps.datasource.test.failed', 'Connection test failed: {message}').replace('{message}', response.data.message));
      }
    } catch (err) {
      console.error("Error testing connection:", err);
      setError(translate('componentProps.datasource.test.error', 'Failed to test connection.'));
      toast.error(translate('componentProps.datasource.test.error', 'Failed to test connection.'));
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  // Create HTML for intro text with proper name and user replacements
  const introHtml = translate('componentProps.datasource.test.intro', 'To test the connection for <strong>{name}</strong> with user <strong>{user}</strong>.')
    .replace('{name}', () => escapeHtml(dataSource.name))
    .replace('{user}', () => escapeHtml(dataSource.username || 'unknown'));

  return (
    <CxDialog
      onClose={onClose}
      size="sm"
      titleId="testconnectionmodal-dialog-title"
      icon={<Database />}
      title={translate('componentProps.datasource.test.title', 'Test Connection: {name}').replace('{name}', dataSource.name)}
      closeLabel={translate('componentProps.datasource.test.close', 'Close')}
      error={error}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={isLoading} className="cx-btn">
            {translate('componentProps.datasource.test.close', 'Close')}
          </button>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isLoading || (!useStoredPassword && !password)}
            className="cx-btn cx-btn--primary"
          >
            {isLoading ? (
              <>
                <Loader2 size={13} className="cx-dlg-spin" />
                {translate('componentProps.datasource.test.testing', 'Testing...')}
              </>
            ) : (
              translate('componentProps.datasource.test.button', 'Test Connection')
            )}
          </button>
        </>
      )}
    >
      <p className="cx-dlg-text" dangerouslySetInnerHTML={{ __html: sanitizeHtml(introHtml) }} />

      <CxField>
        <label className="cx-dlg-check" htmlFor="useStoredPassword">
          <input
            type="checkbox"
            id="useStoredPassword"
            checked={useStoredPassword}
            onChange={(e) => setUseStoredPassword(e.target.checked)}
          />
          {translate('componentProps.datasource.test.useStored', 'Use stored password')}
        </label>
        {useStoredPassword && (
          <span className="cx-dlg-field__help">
            {translate('componentProps.datasource.test.storedMessage', 'The stored password will be used for testing the connection.')}
          </span>
        )}
      </CxField>

      {!useStoredPassword && (
        <CxField label={translate('componentProps.datasource.form.password', 'Password')} htmlFor="password">
          <div className="cx-dlg-field__row">
            <input
              type={showPassword ? "text" : "password"}
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="cx-dlg-input"
              placeholder={translate('componentProps.datasource.form.password.placeholder', 'Enter database password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="cx-btn cx-btn--icon"
            >
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </CxField>
      )}

      {testResult && (
        <Notice
          tone={testResult.success ? 'ok' : 'danger'}
          title={testResult.success
            ? translate('componentProps.datasource.test.success', 'Connection test successful!')
            : translate('componentProps.datasource.test.failed', 'Connection test failed: {message}').replace('{message}', testResult.message)}
        >
          {testResult.success && testResult.databaseProductName
            ? `${testResult.databaseProductName} ${testResult.databaseProductVersion || ''}`
            : undefined}
        </Notice>
      )}
    </CxDialog>
  );
};

export default TestConnectionModal;
