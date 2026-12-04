import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext.js';

export default function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="wrap status">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
