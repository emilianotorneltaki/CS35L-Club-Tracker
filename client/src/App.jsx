import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './App.css';

import ClubSignup from './pages/ClubSignup';
import ClubDescriptionPage from './pages/ClubDescriptionPage';

function App() {
  // MH7 will provide the authenticated session token.
  const accessToken = null;

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/club/signup"
          element={<ClubSignup />}
        />

        <Route
          path="/club/description"
          element={
            <ClubDescriptionPage accessToken={accessToken} />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

