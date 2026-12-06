import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWorkspaces } from '../hooks/useWorkspaces';

/** Pages for administrators and for owners and builders of at least one workspace; the server checks each workspace. */
const WorkspaceMemberRoute: React.FC = () => {
  const { hasRole } = useAuth() as any;
  const { workspaces, loading } = useWorkspaces();
  if (hasRole?.('ADMIN')) return <Outlet />;
  if (loading) return null;
  return workspaces.some(ws => ws.myRole === 'owner' || ws.myRole === 'builder') ? <Outlet /> : <Navigate to="/forbidden" replace />;
};

export default WorkspaceMemberRoute;
