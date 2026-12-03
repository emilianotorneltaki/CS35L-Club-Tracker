import { Navigate, Routes, Route } from 'react-router-dom';
import './App.css';

import ClubSignup from './pages/ClubSignup';
import ClubLogin from './pages/ClubLogin';
import SearchPage from './pages/SearchPage.jsx';
import ClubPage from './pages/ClubPage.jsx';
import RequireAuth from './auth/RequireAuth.jsx';
import AuthCallback from './pages/AuthCallback.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import RecruitmentSettings from './pages/RecruitmentSettings.jsx';
import SavedClubs from './pages/SavedClubs.jsx';
import ClubDescriptionPage from './pages/ClubDescriptionPage.jsx';
import { useAuth } from './auth/AuthContext.js';

function App() {
  const { token, user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/clubs" replace />} />
      <Route path="/clubs" element={<SearchPage />} />
      <Route path="/clubs/:id" element={<ClubPage />} />
      <Route path="/club/signup" element={<ClubSignup />} />
      <Route path="/club/login" element={<ClubLogin />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <Dashboard />
          </RequireAuth>
        }
      />

      <Route
        path="/club/description"
        element={
          <RequireAuth>
            {user?.clubId ? (
              <ClubDescriptionPage accessToken={token} />
            ) : (
              <Navigate to="/dashboard" replace />
            )}
          </RequireAuth>
        }
      />

      <Route
        path="/club/recruitment"
        element={
          <RequireAuth>
            <RecruitmentSettings />
          </RequireAuth>
        }
      />

      <Route
        path="/saved"
        element={
          <RequireAuth>
            <SavedClubs />
          </RequireAuth>
        }
      />

      <Route
        path="*"
        element={
          <main className="page">
            <p className="status">Page not found</p>
          </main>
        }
      />
    </Routes>
  );
}

export default App;
