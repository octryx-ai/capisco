import React from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { devLog } from '../utils/logger';
import { Loading } from './ui';

export const RoleBasedRoute = ({ requiredRoles = [] }) => {
  const { t } = useTranslation();
  const { isAuthenticated, user, hasRole, loading } = useAuth();
  const location = useLocation();

  // Log the route protection check
  devLog("Role-based route check", { 
    isAuthenticated, 
    hasUser: !!user, 
    currentPath: location.pathname,
    requiredRoles,
    userRoles: user?.roles
  });
  
  if (loading) {
    // Show loading state while checking authentication
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <Loading />
        <p className="mt-4 text-center text-gray-600">{t('app.checkingPermissions', { defaultValue: "Checking the permissions..." })}</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect unauthenticated users to login
    devLog("User not authenticated, redirecting to login");
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If no specific roles are required, allow access
  if (!requiredRoles.length) {
    return <Outlet />;
  }

  // Check if user has at least one of the required roles
  const hasRequiredRole = requiredRoles.some(role => hasRole(role));
  
  if (!hasRequiredRole) {
    // User does not have the required role, redirect to forbidden page
    devLog("Access denied for path", { 
      path: location.pathname,
      requiredRoles,
      userRoles: user?.roles 
    });
    return <Navigate to="/forbidden" replace />;
  }

  // User is authenticated and has the required role, render the protected content
  return <Outlet />;
};

export default RoleBasedRoute;