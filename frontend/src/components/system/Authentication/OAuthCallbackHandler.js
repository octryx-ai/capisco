import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import axios from 'axios';
import { toast } from 'react-toastify';
import { devLog, errorLog } from '../../../utils/logger';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Loading } from '../../ui';

/** Callback URLs this page has already handed to the server (module-wide: survives a remount). */
const handledCallbacks = new Set();

const OAuthCallbackHandler = () => {
  const [status, setStatus] = useState('processing');
  const [message, setMessage] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { getBackendUrl, handleOAuthLoginSuccess } = useAuth();
  const { translate } = useDynamicTranslation();

  useEffect(() => {
    // Set the initial message with translation
    setMessage(translate('componentProps.authsetting.oauthCallback.processing', 'Processing your authentication...'));
  }, [translate]);

  useEffect(() => {
    // A code is good for one exchange: a second run of this effect (StrictMode, a re-render) must not send it
    // again - the server would refuse it as already processed (409).
    const currentUrl = `${location.pathname}${location.search}`;
    if (handledCallbacks.has(currentUrl)) return;
    handledCallbacks.add(currentUrl);

    const processOAuthCallback = async () => {
      try {
        // Get the query parameters
        const queryParams = new URLSearchParams(location.search);
        const code = queryParams.get('code');
        const state = queryParams.get('state');
        const error = queryParams.get('error');

        devLog('OAuth callback received', {
          hasCode: !!code,
          hasState: !!state,
          error: error || 'none'
        });

        if (error) {
          setStatus('error');
          setMessage(`${translate('componentProps.authsetting.oauthCallback.error.title', 'Authentication Failed')}: ${error}`);
          toast.error(`${translate('componentProps.authsetting.oauthCallback.error.title', 'Authentication Failed')}: ${error}`);
          return;
        }

        if (!code || !state) {
          setStatus('error');
          setMessage(translate('componentProps.authsetting.oauthCallback.error.missingParams', 'Missing required parameters (code or state)'));
          toast.error(translate('componentProps.authsetting.oauthCallback.error.invalidResponse', 'Invalid OAuth response'));
          return;
        }

        // The state is the server's own (issued with an HttpOnly cookie when the sign-in started):
        // it is handed back unread, the cookie goes along with credentials.
        const backendUrl = getBackendUrl();
        const response = await axios.get(`${backendUrl}/oauth2/authorize`, {
          params: { code, state },
          withCredentials: true
        });

        devLog('Backend response received', { success: response.data?.success });

        if (!response.data?.success || !response.data?.token) {
          throw new Error(translate('componentProps.authsetting.oauthCallback.error.failedProcessing', 'Failed to process authentication'));
        }
        const mustChangePassword = response.data.mustChangePassword === true;
        const userData = {
          ...(response.data.user || {}),
          groups: response.data.user?.groups || [],
          // As with the password login: the app then shows only the password-change screen (ProtectedRoute)
          mustChangePassword
        };
        if (!handleOAuthLoginSuccess(response.data.token, userData)) {
          throw new Error(translate('componentProps.authsetting.oauthCallback.error.failedProcessing', 'Failed to process authentication'));
        }
        if (mustChangePassword) {
          navigate('/', { replace: true });
          return;
        }
        setStatus('success');
        setMessage(translate('componentProps.authsetting.oauthCallback.success.redirecting', 'Authentication successful! Redirecting.'));
        toast.success(translate('componentProps.authsetting.oauthCallback.success.title', 'Authentication Successful!'));
        setTimeout(() => {
          navigate('/');
        }, 1000);
      } catch (err) {
        errorLog('Error processing OAuth callback:', err);
        setStatus('error');
        if (err.response?.status === 409) {
          // Refused: an account with this identity exists and is not linked, or this sign-in was already processed
          const reason = typeof err.response.data?.error === 'string' ? err.response.data.error : '';
          setMessage(
            translate(
              'componentProps.authsetting.oauthCallback.error.conflict',
              'This sign-in was refused: an account with this identity already exists or the sign-in was already processed. Ask an administrator, or sign in the usual way.'
            ) + (reason ? ` (${reason})` : '')
          );
        } else if (err.response?.status === 403 && typeof err.response.data?.error === 'string') {
          // Not allowed by the provider settings (domain, unverified address, no account): the server says why.
          setMessage(err.response.data.error);
        } else {
          setMessage(translate('componentProps.authsetting.oauthCallback.error.failedProcessing', 'Failed to process authentication'));
        }
        toast.error(translate('componentProps.authsetting.oauthCallback.error.title', 'Authentication Failed'));
      }
    };

    processOAuthCallback();
  }, [location.pathname, location.search, navigate, getBackendUrl, handleOAuthLoginSuccess, translate]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-12 w-12 bg-gradient-to-r from-blue-700 to-blue-600 rounded-md flex items-center justify-center text-white font-bold text-xl">A</div>
        </div>
        <h2 className="mt-6 text-center text-2xl font-extrabold text-gray-900">
          {translate('componentProps.authsetting.oauthCallback.title', 'OAuth Authentication')}
        </h2>

        <div className="mt-6 bg-white py-8 px-4 rounded-md sm:px-10">
          {status === 'processing' && <Loading />}

          {status === 'success' && (
            <div className="text-center">
              <svg className="mx-auto h-12 w-12 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
              </svg>
              <p className="mt-2 text-lg text-gray-900">{translate('componentProps.authsetting.oauthCallback.success.title', 'Authentication Successful!')}</p>
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{message}</p>
            </div>
          )}

          {status === 'error' && (
            <div className="text-center">
              <svg className="mx-auto h-12 w-12 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
              </svg>
              <p className="mt-2 text-lg text-red-900">{translate('componentProps.authsetting.oauthCallback.error.title', 'Authentication Failed')}</p>
              <p className="mt-2 text-sm text-gray-700">{message}</p>
              <button className="btn-primary" onClick={() => navigate('/login')}>
                {translate('componentProps.authsetting.oauthCallback.error.returnToLogin', 'Return to Login')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OAuthCallbackHandler;
