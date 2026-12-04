import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { earlyFetch } from '../services/earlyResponses';
import { clearApiCache } from '../utils/apiCache';
import { endServerSession } from '../utils/serverLogout';
import { devLog, errorLog } from '../utils/logger';
import { translate } from '../appbuilder/utils/translate';
import { clearTranslationSession, confirmTranslationSession } from '../i18n';

const AuthContext = createContext();

// Helper to get backend URL
const getBackendUrl = () => {
  return process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
};

export const AuthProvider = ({ children }) => {
  // Initialize user state from localStorage if available
  const storedUserData = localStorage.getItem('user_data');
  const initialUser = storedUserData ? JSON.parse(storedUserData) : null;
  
  const [isAuthenticated, setIsAuthenticated] = useState(!!initialUser);
  const [user, setUser] = useState(initialUser);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [backendStatus, setBackendStatus] = useState({ ok: true, message: '' });
  const [token, setToken] = useState(localStorage.getItem('auth_token') || null);
  // What sign-in the server offers: password form and/or trusted sign-in proxy session.
  const [loginOptions, setLoginOptions] = useState({ localLoginEnabled: true, trustedHeaderEnabled: false });

  const [translationIdentity, setTranslationIdentity] = useState(null);
  const [translationStatus, setTranslationStatus] = useState('pending');
  const [translationRetry, setTranslationRetry] = useState(0);
  const translationRun = useRef(0);
  const authenticationRun = useRef(0);
  const confirmedTranslations = useCallback((sessionToken) => {
    // Clear synchronously: no render for a new account may reuse the old core.
    clearTranslationSession();
    setTranslationStatus('pending');
    setTranslationIdentity({ token: sessionToken });
  }, []);

  useEffect(() => {
    const run = ++translationRun.current;
    if (!translationIdentity) {
      // Signed out: no texts are loaded (the server serves them only after a sign-in); the login page uses its
      // built-in defaults.
      if (translationRetry > 0) setTranslationStatus('public');
      return;
    }
    setTranslationStatus('pending');
    confirmTranslationSession(translationIdentity.token).then(loaded => {
      if (translationRun.current === run) setTranslationStatus(loaded ? 'ready' : 'failed');
    }).catch(() => {
      // A bundle outage is not an authentication failure. Keep the valid JWT
      // and let the user retry without another password or SSO ceremony.
      if (translationRun.current === run) setTranslationStatus('failed');
    });
    return () => { translationRun.current += 1; clearTranslationSession(); };
  }, [translationIdentity, translationRetry]);

  // Function to get the current JWT auth header
  const getApiHeaders = useCallback((includeContentType = true) => {
    const headers = {};
    const storedToken = localStorage.getItem('auth_token');

    if (storedToken) {
      // Ensure the token has the Bearer prefix
      headers.Authorization = storedToken.startsWith('Bearer ') ? storedToken : `Bearer ${storedToken}`;
    }
    
    if (includeContentType) {
        headers['Content-Type'] = 'application/json';
    }
    return headers;
  }, []);

  // Stores what a successful sign-in answered - password login and proxy session alike.
  const applySession = useCallback((responseData, expectedRun = authenticationRun.current) => {
    if (expectedRun !== authenticationRun.current) return false;
    const jwtToken = `Bearer ${responseData.token}`;
    const userData = {
        id: responseData.id,
        username: responseData.username,
        email: responseData.email,
        roles: responseData.roles,
        groups: responseData.groups || [],
        // The session's data access: tells the UI whether this user can
        // see business data at all. Without it a user without a tenant
        // would only see empty tables and take that for "there is no
        // data".
        tenantAccess: responseData.tenantAccess || null,
        // Set while the password has to be changed first: the app then shows
        // only the password-change screen (ProtectedRoute).
        mustChangePassword: responseData.mustChangePassword === true
    };
    confirmedTranslations(jwtToken);
    localStorage.setItem('auth_token', jwtToken);
    localStorage.setItem('user_data', JSON.stringify(userData));
    setUser(userData);
    setIsAuthenticated(true);
    setBackendStatus({ ok: true, message: '' }); // Clear any backend errors
    return true;
  }, [confirmedTranslations]);

  // Check for existing JWT session on initial load
  useEffect(() => {
    const run = ++authenticationRun.current;
    const checkAuthStatus = async () => {
      setLoading(true);
      setError(null);
      const storedToken = localStorage.getItem('auth_token');
      
      // If we already have user data in state, consider us authenticated initially
      // This prevents flickering on page reload
      if (user && storedToken) {
        setIsAuthenticated(true);
      }
      
      try {
        const backendUrl = getBackendUrl();
        // Behind a trusted sign-in proxy the server says so in index.html: then
        // the proxy session is the first and only request before the app can
        // start. The other way (hello, then login-options, then the session)
        // costs three sequential round trips.
        const authMode = typeof window !== 'undefined' ? window.__APP_AUTH_MODE__ : undefined;
        if (authMode === 'trusted' || authMode === 'trusted+local') {
          fetch(`${backendUrl}/api/auth/public/login-options`)
            .then((r) => (r.ok ? r.json() : null))
            .then((options) => { if (options) setLoginOptions(options); })
            .catch(() => undefined);
          const sessionResponse = await earlyFetch(`${backendUrl}/api/auth/trusted-session`, { method: 'POST' });
          if (run !== authenticationRun.current) return;
          if (sessionResponse.ok) {
            setBackendStatus({ ok: true, message: '' });
            applySession(await sessionResponse.json(), run);
            devLog("Signed in through the trusted sign-in proxy");
            return;
          }
          devLog("No proxy session", { status: sessionResponse.status });
          if (authMode === 'trusted') {
            clearSession();
            return;
          }
          // trusted+local: fall through to the stored-token check below
        }
        // Reachability and the sign-in options in one request: login-options is
        // the endpoint the server answers before a sign-in.
        const optionsResponse = await fetch(`${backendUrl}/api/auth/public/login-options`);
        if (run !== authenticationRun.current) return;
        
        if (optionsResponse.ok) {
          // Backend is available, reset any backend error status
          setBackendStatus({ ok: true, message: '' });
          
          const options = await optionsResponse.json().catch(() => null);
          if (run !== authenticationRun.current) return;
          if (options) setLoginOptions(options);

          if (options?.trustedHeaderEnabled) {
            // Behind a trusted sign-in proxy: ask for the session on EVERY load.
            // A token left in the browser may belong to the previous proxy user.
            const sessionResponse = await fetch(`${backendUrl}/api/auth/trusted-session`, { method: 'POST' });
            if (run !== authenticationRun.current) return;
            if (sessionResponse.ok) {
              applySession(await sessionResponse.json(), run);
              devLog("Signed in through the trusted sign-in proxy");
              return;
            }
            devLog("No proxy session", { status: sessionResponse.status });
            if (!options.localLoginEnabled) {
              clearSession();
              return;
            }
          }

          // Only proceed with auth check if we have a token
          if (storedToken) {
            const meResponse = await fetch(`${backendUrl}/api/auth/me`, {
              method: 'GET',
              headers: getApiHeaders(false),
            });
            if (run !== authenticationRun.current) return;

            if (meResponse.ok) {
              const userData = await meResponse.json();
              if (run !== authenticationRun.current) return;
              confirmedTranslations(storedToken);
              setUser(userData);
              setIsAuthenticated(true);
              localStorage.setItem('user_data', JSON.stringify(userData));
              devLog("Authentication verified with backend");
            } else {
              devLog("Stored token invalid or expired", { status: meResponse.status });
              clearSession(); // Clear invalid session
            }
          } else {
            // No token, ensure logged out state
            clearSession();
          }
        } else {
          // Backend not available
          setBackendStatus({
            ok: false,
            message: translate('app.auth.serverUnreachableStatus',
              'The server could not be reached. Status: {{status}}', { status: optionsResponse.status })
          });
          // Don't logout if backend is not available, maintain local state
          if (!user) {
            clearSession();
          }
        }
      } catch (e) {
        if (run !== authenticationRun.current) return;
        errorLog("Error checking connection", e);
        setBackendStatus({
          ok: false,
          message: translate('app.auth.serverUnreachable',
            'The server cannot be reached. Is the backend running?')
        });
        // Don't logout on connection error if we have a user, maintain state
        if (!user) {
          clearSession();
        }
      } finally {
        if (run === authenticationRun.current) setLoading(false);
      }
    };
    
    checkAuthStatus();
    return () => { authenticationRun.current += 1; clearTranslationSession(); };
     
  }, []);

  // Login function using JWT endpoint
  const login = useCallback(async (username, password) => {
    const run = ++authenticationRun.current;
    setError(null);
    setLoading(true);

    try {
      const backendUrl = getBackendUrl();
      const response = await fetch(`${backendUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password }) // Changed email to username
      });

      const responseData = await response.json().catch(() => ({}));

      if (run !== authenticationRun.current) return false;
      if (response.status === 429) {
        throw new Error(translate('app.auth.rateLimited',
          'Too many sign-in attempts from this address. Please wait a few minutes and try again.'));
      }
      if (response.ok) {
        applySession(responseData, run);
        setLoading(false);
        return true;
      } else {
         const errorMessage = responseData.message || translate('app.auth.loginFailedStatus',
           'Sign-in failed: {{statusText}} (status {{status}})',
           { statusText: response.statusText, status: response.status });
         throw new Error(errorMessage);
      }
    } catch (err) {
      if (run !== authenticationRun.current) return false;
      errorLog("Login error", err);
      // Cleared first: clearing resets the error, and the reason must stay visible on the login page.
      clearSession();
      setError(err.message || translate('app.auth.loginFailedHint',
        'Sign-in failed. Check the user name, the password and whether the backend is up.'));
      setLoading(false);
      return false;
    }
  }, []);

  // Register new user - Implement API Call (ensure API key logic removed if present)
  const register = useCallback(async (username, email, password) => {
    setError(null);
    setLoading(true);

    try {
      const backendUrl = getBackendUrl();
      const response = await fetch(`${backendUrl}/api/auth/register`, { // Correct endpoint
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, email, password })
      });

      const responseData = await response.json();

      if (response.ok) {
        setLoading(false);
        return { success: true, message: responseData.message
          || translate('app.auth.registered', 'Registration successful.') };
      } else {
        throw new Error(responseData.message || translate('app.auth.registerFailedStatus',
          'Registration failed: {{statusText}}', { statusText: response.statusText }));
      }
    } catch (err) {
      console.error("Registration error:", err);
      setError(err.message || translate('app.auth.registerFailed', 'Registration failed.'));
      setLoading(false);
      return { success: false, message: err.message
        || translate('app.auth.registerFailed', 'Registration failed.') };
    }
  }, []);

  // Forgets the session in this browser only; for stale or refused tokens and failed sign-ins.
  const clearSession = useCallback(() => {
    authenticationRun.current += 1;
    setLoading(false);
    // Reference data hangs off the user - on a switch nothing may remain.
    clearApiCache();
    translationRun.current += 1;
    clearTranslationSession();
    setTranslationIdentity(null);
    setTranslationStatus('pending');
    setTranslationRetry(value => value + 1);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    setIsAuthenticated(false);
    setUser(null);
    setError(null);
  }, []);

  // The user signs out: the server revokes the session (token read before it is cleared), then the browser forgets it.
  const logout = useCallback(() => {
    endServerSession();
    clearSession();
  }, [clearSession]);

  // Changes the own password. The answer is a fresh session without the
  // password-change restriction, applied like a sign-in.
  const changePassword = useCallback(async (currentPassword, newPassword) => {
    try {
      const response = await fetch(`${getBackendUrl()}/api/auth/change-password`, {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        applySession(data);
        return { ok: true };
      }
      return { ok: false, code: data.code || null, message: data.message || null };
    } catch (err) {
      errorLog("Password change error", err);
      return { ok: false, code: 'NETWORK', message: null };
    }
  }, [applySession, getApiHeaders]);

  const hasRole = useCallback((role) => {
    if (!user || !user.roles || !Array.isArray(user.roles)) {
      return false;
    }
    
    // Handle both with and without ROLE_ prefix
    const checkRole = role.startsWith('ROLE_') ? role : `ROLE_${role.toUpperCase()}`;
    const normalizedRole = role.startsWith('ROLE_') ? role.substring(5).toUpperCase() : role.toUpperCase();
    
    return user.roles.some(r => 
      r.toUpperCase() === checkRole.toUpperCase() || 
      r.toUpperCase() === normalizedRole
    );
  }, [user]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Add a method to handle OAuth login success
  const handleOAuthLoginSuccess = useCallback((tokenData, userData) => {
    if (tokenData) {
      authenticationRun.current += 1;
      const jwtToken = tokenData.startsWith('Bearer ') ? tokenData : `Bearer ${tokenData}`;
      confirmedTranslations(jwtToken);
      localStorage.setItem('auth_token', jwtToken);
      localStorage.setItem('user_data', JSON.stringify(userData));
      setUser(userData);
      setIsAuthenticated(true);
      setLoading(false);
      return true;
    }
    return false;
  }, []);

  /*
   * The context value is memoised and its functions are stable (useCallback). Otherwise every render re-renders all
   * consumers and re-runs effects that depend on getApiHeaders or getBackendUrl, repeating /api/menu,
   * /api/applications/mine and /api/auth/me requests.
   */
  const contextValue = useMemo(() => ({
    isAuthenticated,
    user,
    login,
    logout,
    register,
    loading: loading || (isAuthenticated && translationStatus !== 'ready'),
    error,
    clearError,
    hasRole,
    getApiHeaders,
    backendStatus,
    getBackendUrl,
    handleOAuthLoginSuccess,
    loginOptions,
    changePassword
  }), [isAuthenticated, user, login, logout, register, loading, error,
       clearError, hasRole, getApiHeaders, backendStatus, handleOAuthLoginSuccess, loginOptions, translationStatus,
       changePassword]);

  return (
    <AuthContext.Provider value={contextValue}>
      {isAuthenticated && !loading && !translationIdentity && !backendStatus.ok
        ? <div role="alert" style={{ padding: 24 }}>
            <p>{backendStatus.message}</p>
            <button type="button" onClick={() => window.location.reload()}>
              {translate('app.auth.retryConnection', 'Retry connection')}
            </button>
          </div>
        : isAuthenticated && !loading && translationStatus === 'failed'
        ? <div role="alert" style={{ padding: 24 }}>
            <p>{translate('app.auth.translationsFailed', 'Translations could not be loaded.')}</p>
            <button type="button" onClick={() => setTranslationRetry(value => value + 1)}>
              {translate('app.auth.retryTranslations', 'Retry translations')}
            </button>
          </div>
        : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
