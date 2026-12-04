import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { devLog } from '../utils/logger'; // Import centralized logger utility
import { Loading } from './ui';
import PasswordChangeRequired from './Login/PasswordChangeRequired';

export const ProtectedRoute = () => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  // Use the imported devLog function instead of local devLogger
  devLog("Protected route state check", { isAuthenticated, hasUser: !!user, isLoading: loading });
  
  if (loading) {
    // Show loading state while checking authentication
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <Loading />
        <p className="mt-4 text-center text-gray-600">Verifying authentication...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect unauthenticated users to login
    devLog("User not authenticated, redirecting to login");
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // A password the administrator knows has to be replaced first: no
  // navigation and no other route until it is (the server enforces the same).
  if (user?.mustChangePassword) {
    return <PasswordChangeRequired />;
  }

  // User is authenticated, render the protected content
  return <Outlet />;
};
