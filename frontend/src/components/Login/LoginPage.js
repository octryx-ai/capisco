import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LogIn, Mail, Lock, AlertCircle, Chrome, Key, User as UserIcon } from 'lucide-react';
import authService from '../../services/authService';
import { devLog, errorLog } from '../../utils/logger'; // Import our centralized logging utilities
import useDynamicTranslation from '../../hooks/useDynamicTranslation';

const LoginPage = () => {
  const { t } = useTranslation();
  const { translate } = useDynamicTranslation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthProviders, setOauthProviders] = useState([]);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [oauthError, setOauthError] = useState(null); // Add this state variable for OAuth-specific errors
  const { login, error, clearError, getBackendUrl, loginOptions } = useAuth();
  const navigate = useNavigate();

  // Fetch enabled OAuth providers
  useEffect(() => {
    const fetchOAuthProviders = async () => {
      try {
        // Replace console.log with devLog
        devLog("Fetching OAuth providers from LoginPage");
        const response = await authService.getOAuthProviders();
        
        // Filter only enabled providers
        const enabledProviders = response.data.filter(provider => provider.enabled === true);
        devLog("Enabled OAuth providers count", { count: enabledProviders.length });
        
        setOauthProviders(enabledProviders);
      } catch (err) {
        // Replace console.error with errorLog
        errorLog("Error fetching OAuth providers", err);
      } finally {
        setLoadingProviders(false);
      }
    };

    fetchOAuthProviders();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    clearError(); // Clear previous errors

    try {
      const success = await login(username, password); // Call login with username and password
      if (success) {
        navigate('/'); // Redirect on success
      }
      // Error state is handled by AuthContext
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuthLogin = async (provider) => {
    setOauthError(null);
    try {
      devLog(`Starting OAuth login flow`, { provider: provider.name, providerId: provider.id });

      // The server picks state and PKCE verifier and binds them to this browser with an HttpOnly cookie -
      // hence credentials included. It answers the provider URL to go to.
      const response = await fetch(`${getBackendUrl()}/api/auth/prepare-oauth-login/${encodeURIComponent(provider.id)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: window.location.origin })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data?.authorizationUrl !== 'string' || !data.authorizationUrl) {
        throw new Error(`OAuth start failed (status ${response.status})`);
      }

      window.location.assign(data.authorizationUrl);
    } catch (error) {
      errorLog("Error starting OAuth login", error);
      setOauthError("Failed to initiate OAuth login. Please try again later.");
    }
  };

  // Helper to get provider icon
  const getProviderIcon = (type) => {
    switch (type.toUpperCase()) {
      case 'GOOGLE':
        return <Chrome className="h-5 w-5" />; // Use Chrome icon as a replacement for Google
      case 'JWT':
        return <Key className="h-5 w-5" />;
      default:
        // Default icon for other providers
        return <LogIn className="h-5 w-5" />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-12 w-12 bg-gradient-to-r from-blue-700 to-blue-600 rounded-md flex items-center justify-center text-white font-bold text-xl">
            A
          </div>
        </div>
        <h2 className="mt-6 text-center text-2xl font-extrabold text-gray-900">
          {translate('login.title', 'Capisco')}
        </h2>
        <p className="mt-2 text-center text-sm text-gray-600">
          {translate('login.subtitle', 'Please sign in to continue')}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 border border-gray-200 sm:rounded-md sm:px-10">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative" role="alert">
              <div className="flex items-center">
                <AlertCircle className="h-5 w-5 mr-2" />
                <span>{error}</span>
              </div>
              <button 
                className="absolute top-0 bottom-0 right-0 px-4 py-3" 
                onClick={clearError}
              >
                <span className="sr-only">{t('widget.close', { defaultValue: "Close" })}</span>
                <span className="text-2xl">&times;</span>
              </button>
            </div>
          )}
          
          {/* Display OAuth error if present */}
          {oauthError && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative" role="alert">
              <div className="flex items-center">
                <AlertCircle className="h-5 w-5 mr-2" />
                <span>{oauthError}</span>
              </div>
              <button 
                className="absolute top-0 bottom-0 right-0 px-4 py-3" 
                onClick={() => setOauthError(null)}
              >
                <span className="sr-only">{t('widget.close', { defaultValue: "Close" })}</span>
                <span className="text-2xl">&times;</span>
              </button>
            </div>
          )}

          {loginOptions?.localLoginEnabled === false ? (
            // Behind a trusted sign-in proxy there is no password here: the proxy signs in.
            <p className="text-sm text-gray-700" role="status">
              {translate('login.proxyOnly',
                'Sign-in happens through the sign-in proxy in front of Capisco. Open Capisco from there - or reload if you just signed in.')}
            </p>
          ) : (
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-700">
                {translate('login.username', 'Username')}
              </label>
              <div className="mt-1 relative rounded-md">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <UserIcon className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input pl-10 w-full"
                  placeholder={translate('login.username', 'Username')}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                {translate('login.password', 'Password')}
              </label>
              <div className="mt-1 relative rounded-md">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pl-10 w-full"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <input
                  id="remember-me"
                  name="remember-me"
                  type="checkbox"
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-900">
                  {translate('login.rememberMe', 'Stay signed in')}
                </label>
              </div>

              <div className="text-sm">
                <Link to="/forgot-password" className="font-medium text-blue-600 hover:text-blue-500">
                  {translate('login.forgotPassword', 'Forgot password?')}
                </Link>
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full"
              >
                {isSubmitting ? (
                  <span className="flex items-center">
                    <span className="animate-spin h-4 w-4 mr-2 border-2 border-white border-t-transparent rounded-full"></span>
                    {translate('login.signingIn', 'Signing in…')}
                  </span>
                ) : (
                  <span className="flex items-center">
                    <LogIn className="h-4 w-4 mr-2" />
                    {translate('login.signIn', 'Sign in')}
                  </span>
                )}
              </button>
            </div>
          </form>
          )}

          {/* OAuth Provider Buttons */}
          {!loadingProviders && oauthProviders.length > 0 && (
            <div className="mt-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-300" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-white text-gray-500 dark:text-gray-400">{t('app.login.orContinueWith', { defaultValue: "Or continue with" })}</span>
                </div>
              </div>
              
              <div className="mt-6 space-y-3">
                {oauthProviders.map(provider => (
                  <button
                    key={provider.id}
                    onClick={() => handleOAuthLogin(provider)}
                    className="btn-secondary w-full"
                  >
                    <span className="flex items-center">
                      {getProviderIcon(provider.type)}
                      <span className="ml-2">{translate('login.signInWith', 'Sign in with')} {provider.name}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {loadingProviders && (
            <div className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">
              <span className="inline-block animate-spin h-4 w-4 mr-2 border-2 border-gray-500 border-t-transparent rounded-full"></span>
              {translate('login.loadingOptions', 'Loading sign-in options…')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
