import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// Public pages
import SchoolSphereLanding from './features/site/SchoolSphereLanding';
import SignIn from './features/auth/SignIn';
import ForgotPassword from './features/auth/ForgotPassword';
import ResetPassword from './features/auth/ResetPassword';
import EmailVerification from './features/auth/EmailVerification';
import InformationPage from './features/site/InformationPage';
import Terms from './features/legal/Terms';
import Privacy from './features/legal/Privacy';
import CertificatePage from './features/certificates/CertificatePage';
import FeeReceiptPage from './features/finance/FeeReceiptPage';
import SessionGate from './features/auth/SessionGate';
import SchoolSignOut, { beginSignOut } from './features/auth/SchoolSignOut';

// Import styles
import './styles/common.css';
import './features/legal/LegalTheme.css';
import './workspaces/SchoolPortal.css';
import './workspaces/SchoolEnrollment.css';
import './workspaces/WorkspaceTheme.css';
import './styles/Appearance.css';

const Profile = React.lazy(() => import('./features/account/Profile'));
const SchoolPortal = React.lazy(() => import('./workspaces/SchoolPortal'));
const PlatformPortal = React.lazy(() => import('./workspaces/PlatformPortal'));
const ParentPortal = React.lazy(() => import('./workspaces/ParentPortal'));

function PagePosition() {
  const { pathname } = useLocation();
  React.useLayoutEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior:'instant' });
    else window.scrollTo({ top:0, behavior:'instant' });
  }, [pathname]);
  return null;
}

// Preserve bookmarks to the retired quiz screens.
const schoolRedirects = [
  '/dashboard', '/quiz', '/quiz/:quizId', '/results', '/all-results',
  '/results/:resultId', '/practice', '/test-quiz'
];

const PublicRoute = ({ children }) => {
  const [isChecking, setIsChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [workspace, setWorkspace] = useState('/school');

  useEffect(() => {
    const checkAuth = () => {
      try {
        const token = localStorage.getItem('authToken');
        const user = localStorage.getItem('user');
        setIsAuthenticated(!!(token && user));
        if (user) {
          const role = JSON.parse(user).role;
          setWorkspace(role === 'superadmin' ? '/platform' : role === 'parent' ? '/parent' : '/school');
        }
      } catch (error) {
        console.error('Auth check error:', error);
        setIsAuthenticated(false);
      } finally {
        setIsChecking(false);
      }
    };

    checkAuth();
  }, []);

  if (isChecking) {
    return (
      <div className="auth-loading">
        <div className="loading-content">
          <div className="loading-spinner"></div>
          <h3>Loading...</h3>
          <p>Preparing your experience</p>
        </div>
      </div>
    );
  }

  return !isAuthenticated ? children : <Navigate to={workspace} replace />;
};

// Main App Component
export default function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [globalSuccess, setGlobalSuccess] = useState('');
  const [signingOut, setSigningOut] = useState(null);

  // Initialize app
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Handle URL parameters for global messages
        const params = new URLSearchParams(window.location.search);
        const successMsg = params.get('success');
        const errorMsg = params.get('error');

        if (successMsg) {
          setGlobalSuccess(decodeURIComponent(successMsg));
          setTimeout(() => setGlobalSuccess(''), 5000);
        }

        if (errorMsg) {
          setGlobalError(decodeURIComponent(errorMsg));
          setTimeout(() => setGlobalError(''), 5000);
        }

        // Clean up URL parameters
        if (successMsg || errorMsg) {
          const url = new URL(window.location);
          url.searchParams.delete('success');
          url.searchParams.delete('error');
          window.history.replaceState({}, '', url);
        }

        // Check if we need to initialize user preferences
        const userPrefs = localStorage.getItem('userPreferences');
        if (!userPrefs) {
          const defaultPrefs = {
            theme: 'light',
            language: 'en',
            emailNotifications: true,
            pushNotifications: false,
            weeklyReport: true,
            achievementAlerts: true
          };
          localStorage.setItem('userPreferences', JSON.stringify(defaultPrefs));
        }

        setIsInitialized(true);
      } catch (error) {
        console.error('App initialization error:', error);
        setGlobalError('Failed to initialize app. Please refresh the page.');
        setIsInitialized(true);
      }
    };

    initializeApp();
  }, []);

  // Auto-clear global messages
  useEffect(() => {
    if (globalError) {
      const timer = setTimeout(() => setGlobalError(''), 8000);
      return () => clearTimeout(timer);
    }
  }, [globalError]);

  useEffect(() => {
    if (globalSuccess) {
      const timer = setTimeout(() => setGlobalSuccess(''), 6000);
      return () => clearTimeout(timer);
    }
  }, [globalSuccess]);

  const handleAuthSuccess = (userData) => {
    try {
      // Store authentication data
      if (userData.token) {
        localStorage.setItem('authToken', userData.token);
      }

      if (userData.user) {
        localStorage.setItem('user', JSON.stringify(userData.user));

        // Initialize user stats if not present
        const existingStats = localStorage.getItem('userStats');
        if (!existingStats) {
          const defaultStats = {
            totalQuizzes: 0,
            averageScore: 0,
            bestScore: 0,
            streak: 0,
            rank: 'Beginner',
            quizzesThisWeek: 0,
            totalTime: 0
          };
          localStorage.setItem('userStats', JSON.stringify(defaultStats));
        }

        setGlobalSuccess(`Welcome ${userData.user.name || userData.user.firstName || 'to SchoolSphere'}!`);
      }

    } catch (error) {
      console.error('Error handling auth success:', error);
      setGlobalError('Authentication successful, but there was an error. Please try refreshing the page.');
    }
  };

  const handleAuthError = (error) => {
    console.error('Authentication error:', error);

    let errorMessage = 'An authentication error occurred. Please try again.';

    if (error && typeof error === 'object') {
      if (error.message) {
        errorMessage = error.message;
      } else if (error.error && error.field) {
        errorMessage = `${error.field}: ${error.message}`;
      }
    } else if (typeof error === 'string') {
      errorMessage = error;
    }

    setGlobalError(errorMessage);
  };

  const handleLogout = useCallback(() => {
    setSigningOut({ token: beginSignOut() });
  }, []);

  // Global error handler for network/app errors
  const handleGlobalError = useCallback((error) => {
    console.error('Global error:', error);

    let errorMessage = 'Something went wrong. Please try again.';

    if (error && error.message) {
      if (error.message.includes('Failed to fetch')) {
        errorMessage = 'Network error. Please check your internet connection.';
      } else if (error.message.includes('401')) {
        errorMessage = 'Session expired. Please sign in again.';
        // Auto logout on 401 errors
        setTimeout(() => {
          handleLogout();
        }, 2000);
      } else {
        errorMessage = error.message;
      }
    }

    setGlobalError(errorMessage);
  }, [handleLogout]);

  const handleGlobalSuccess = useCallback((message) => {
    setGlobalSuccess(message);
  }, []);

  if (signingOut) return <SchoolSignOut token={signingOut.token} />;

  // Loading screen for initialization
  if (!isInitialized) {
    return (
      <div className="app-loading">
        <div className="loading-content">
          <div className="loading-icon">
            <i className="fas fa-graduation-cap"></i>
          </div>
          <h2>SchoolSphere</h2>
          <div className="loading-spinner"></div>
          <p>Initializing your learning experience...</p>
          <div className="loading-progress">
            <div className="progress-bar"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <PagePosition/>
      <div className="app">
        {/* Global Alerts */}
        {globalSuccess && (
          <div className="global-alert global-success">
            <div className="alert-content" role="status">
              <i className="fas fa-check-circle"></i>
              <span>{globalSuccess}</span>
            </div>
            <button
              className="alert-close"
              onClick={() => setGlobalSuccess('')}
              aria-label="Close success notification"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}

        {globalError && (
          <div className="global-alert global-error">
            <div className="alert-content" role="alert">
              <i className="fas fa-exclamation-circle"></i>
              <span>{globalError}</span>
            </div>
            <button
              className="alert-close"
              onClick={() => setGlobalError('')}
              aria-label="Close error notification"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}

        <React.Suspense fallback={<div className="school-loading" role="status">Opening workspace…</div>}>
          <Routes>
            <Route path="/" element={<SchoolSphereLanding />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/certificates/verify" element={<CertificatePage verify />} />
            <Route path="/certificates/verify/:code" element={<CertificatePage verify />} />
            {['help', 'contact', '404', 'unauthorized', 'server-error'].map(kind =>
              <Route key={kind} path={'/' + kind} element={<InformationPage key={kind} kind={kind} />} />
            )}

            <Route path="/signin" element={<PublicRoute><SignIn onSuccess={handleAuthSuccess} /></PublicRoute>} />
            <Route path="/signup" element={<PublicRoute><Navigate to="/school" replace /></PublicRoute>} />
            <Route path="/forgot-password" element={<PublicRoute><ForgotPassword onError={handleAuthError} /></PublicRoute>} />
            <Route path="/reset-password/:token" element={
              <PublicRoute>
                <ResetPassword
                  onSuccess={() => handleGlobalSuccess('Password reset successful! You can now sign in with your new password.')}
                  onError={handleAuthError}
                />
              </PublicRoute>
            } />
            <Route path="/verify-email" element={<EmailVerification />} />
            <Route path="/verify-email/:token" element={<EmailVerification />} />

            <Route path="/school" element={
              <SchoolPortal onError={handleGlobalError} onSuccess={handleGlobalSuccess} onLogout={handleLogout} />
            } />
            <Route path="/platform" element={
              <SessionGate><PlatformPortal onSuccess={handleGlobalSuccess} onLogout={handleLogout} /></SessionGate>
            } />
            <Route path="/parent" element={
              <SessionGate><ParentPortal onError={handleGlobalError} onLogout={handleLogout} /></SessionGate>
            } />
            <Route path="/profile" element={
              <SessionGate><Profile onLogout={handleLogout} onError={handleGlobalError} onSuccess={handleGlobalSuccess} /></SessionGate>
            } />
            <Route path="/certificates/records/:id" element={<SessionGate><CertificatePage /></SessionGate>} />
            <Route path="/fees/invoices/:id/receipts/:paymentId" element={<SessionGate><FeeReceiptPage /></SessionGate>} />

            {schoolRedirects.map(path =>
              <Route key={path} path={path} element={<SessionGate><Navigate to="/school" replace /></SessionGate>} />
            )}
            <Route path="/leaderboard" element={<Navigate to="/school" replace />} />
            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
        </React.Suspense>
      </div>
    </Router>
  );
}
