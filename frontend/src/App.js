import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { BrandingProvider } from "@/context/BrandingContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminRoute from "@/components/AdminRoute";
import Login from "@/pages/Login";
import EventsList from "@/pages/EventsList";
import EventMain from "@/pages/EventMain";
import SeatsDashboard from "@/pages/SeatsDashboard";
import GuestDatabase from "@/pages/GuestDatabase";
import AdminUsers from "@/pages/AdminUsers";
import LiveBoard from "@/pages/LiveBoard";
import { Toaster } from "@/components/ui/sonner";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <BrandingProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Navigate to="/login" replace />} />
              <Route path="/events" element={<ProtectedRoute><EventsList /></ProtectedRoute>} />
              <Route path="/events/:id" element={<ProtectedRoute><EventMain /></ProtectedRoute>} />
              <Route path="/events/:id/seats" element={<ProtectedRoute><SeatsDashboard /></ProtectedRoute>} />
              <Route path="/events/:id/guests" element={<ProtectedRoute><GuestDatabase /></ProtectedRoute>} />
              <Route path="/admin/users" element={<AdminRoute><AdminUsers /></AdminRoute>} />
              <Route path="/events/:id/live" element={<LiveBoard />} />
              <Route path="/" element={<Navigate to="/events" replace />} />
              <Route path="*" element={<Navigate to="/events" replace />} />
            </Routes>
            <Toaster />
          </AuthProvider>
        </BrandingProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
