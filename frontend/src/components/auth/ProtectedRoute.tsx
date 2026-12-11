import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { RoleType, PermissionCategory, PermissionAction } from '../../types/auth';
import { getPostAuthRedirect } from '../../utils/authRedirect';
import { mfaSetupRequired, MFA_SETUP_PATH } from '../../services/auth/mfaPolicy';

export const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();

  if (isAuthenticated && role) {
    // Must agree with the login page's own redirect: this renders the moment
    // login succeeds, so a different target here would race it.
    const returnUrl = new URLSearchParams(location.search).get('returnUrl');
    return <Navigate to={getPostAuthRedirect(role, returnUrl)} replace />;
  }

  return <>{children}</>;
};

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, currentUser } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={`/login?returnUrl=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  if (location.pathname !== '/profile' && mfaSetupRequired(currentUser)) {
    return <Navigate to={MFA_SETUP_PATH} replace />;
  }

  return <>{children}</>;
};

export const RoleRoute: React.FC<{
  allowedRoles: RoleType[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { isAuthenticated, role, currentUser } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={`/login?returnUrl=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  if (location.pathname !== '/profile' && mfaSetupRequired(currentUser)) {
    return <Navigate to={MFA_SETUP_PATH} replace />;
  }

  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
};

export const PermissionRoute: React.FC<{
  category: PermissionCategory;
  action: PermissionAction;
  children: React.ReactNode;
}> = ({ category, action, children }) => {
  const { isAuthenticated, hasPermission } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={`/login?returnUrl=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  if (!hasPermission(category, action)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
};
