import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Connect from './pages/Connect';
import Dashboard from './pages/Dashboard';
import Script from './pages/Script';
import './index.css';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Connect />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/script" element={<Script />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;