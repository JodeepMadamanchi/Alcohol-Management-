import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { EventRequestsProvider } from './context/EventRequestsContext';
import { LanguageProvider } from './i18n';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import CitizenPortal from './pages/CitizenPortal';
import ShopkeeperPortal from './pages/ShopkeeperPortal';
import AdminPortal from './pages/AdminPortal';
import HealthcarePortal from './pages/HealthcarePortal';
import { ROLE_ROUTES } from './api/client';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 text-sm font-semibold text-forest-800 dark:bg-charcoal-950 dark:text-sage-200">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_ROUTES[user.role] || '/login'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <EventRequestsProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/citizen"
                  element={
                    <ProtectedRoute allowedRoles={['citizen']}>
                      <CitizenPortal />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/shopkeeper"
                  element={
                    <ProtectedRoute allowedRoles={['shopkeeper']}>
                      <ShopkeeperPortal />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['government_admin']}>
                      <AdminPortal />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/healthcare"
                  element={
                    <ProtectedRoute allowedRoles={['healthcare', 'government_admin']}>
                      <HealthcarePortal />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </EventRequestsProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
