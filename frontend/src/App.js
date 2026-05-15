import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import EventsList from "@/pages/EventsList";
import EventMain from "@/pages/EventMain";
import SeatsDashboard from "@/pages/SeatsDashboard";
import GuestDatabase from "@/pages/GuestDatabase";
import { Toaster } from "@/components/ui/sonner";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/events" element={<ProtectedRoute><EventsList /></ProtectedRoute>} />
            <Route path="/events/:id" element={<ProtectedRoute><EventMain /></ProtectedRoute>} />
            <Route path="/events/:id/seats" element={<ProtectedRoute><SeatsDashboard /></ProtectedRoute>} />
            <Route path="/events/:id/guests" element={<ProtectedRoute><GuestDatabase /></ProtectedRoute>} />
            <Route path="/" element={<Navigate to="/events" replace />} />
            <Route path="*" element={<Navigate to="/events" replace />} />
          </Routes>
          <Toaster />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
