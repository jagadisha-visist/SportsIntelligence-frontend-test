import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';

/**
 * Protected Route component that checks authentication and role-based access
 * @param {Object} props - Component props
 * @param {React.Component} props.children - Child components to render if authorized
 * @param {Array} props.allowedRoles - Array of roles allowed to access this route (optional)
 * @param {boolean} props.requireAuth - Whether authentication is required (default: true)
 */
const ProtectedRoute = ({ 
  children, 
  allowedRoles = [], 
  requireAuth = true 
}) => {
  const location = useLocation();
  const token = localStorage.getItem('BQS_TOKEN');
  const storedRole = localStorage.getItem('BQS_ROLE');
  const userData = useSelector((state) => state.user.profile);

  const hasToken = !!token;
  const hasProfile = !!userData?.value?.profileData;
  const effectiveRole = storedRole || userData?.value?.profileData?.userRole || userData?.value?.profileData?.role;

  // If auth is required but no token at all, redirect immediately
  if (requireAuth && !hasToken) {
    return <Navigate to="/" state={{ from: location, showLogin: true }} replace />;
  }

  // If we have a token but profile isn't loaded yet, avoid redirecting on hard refresh
  if (requireAuth && hasToken && !hasProfile) {
    return <div style={{ padding: 24 }} />; // lightweight placeholder to prevent flicker/redirect
  }

  // If roles are enforced but role not yet known, wait until it is
  if (allowedRoles.length > 0 && !effectiveRole) {
    return <div style={{ padding: 24 }} />;
  }

  // If roles known and not allowed, redirect
  if (allowedRoles.length > 0 && effectiveRole && !allowedRoles.includes(effectiveRole)) {
    return <Navigate to="/" state={{ from: location, unauthorized: true }} replace />;
  }

  return children;
};

export default ProtectedRoute;
