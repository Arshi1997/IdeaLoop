
import {
  Routes,
  Route,
  Navigate
} from "react-router-dom";

// Common Pages
import Login from "./pages/common/Login";
import IdeaDetails from "./pages/common/IdeaDetails";

// Custom Toast
import { Toaster } from "./components/Toast";

// Layout
import MainLayout from "./layouts/MainLayout";

// User Pages
import UserDashboard from "./pages/user/UserDashboard";
import NewIdea from "./pages/user/NewIdea";
import MyIdeas from "./pages/user/MyIdeas";

// Admin Pages
import AdminDashboard from "./pages/admin/AdminDashboard";
import AllIdeas from "./pages/admin/AllIdeas";
import ProgressTracking from "./pages/common/ProgressTracking";
import AIChatbotLanding from "./pages/user/AIChatbotLanding";
import Leaderboard from "./pages/common/Leaderboard";
import OrganizationSettings from "./pages/admin/OrganizationSettings";

// Context
import { IdeaProvider } from "./context/IdeaContext";

// Styles
import "./App.css";


function UpcomingPage({ title }) {

  return (
    <div>

      <div className="page-header">
        <h1>{title}</h1>
      </div>

      <div className="content-card">
        <p>
          This module will be implemented in the next phase.
        </p>
      </div>

    </div>
  );
}


function App() {

  return (
    <IdeaProvider>

      {/* Global Custom Toast Notifications */}

      <Toaster />

      <Routes>

        {/* ============================= */}
        {/* Login */}
        {/* ============================= */}

        <Route
          path="/"
          element={<Login />}
        />

        {/* ============================= */}
        {/* User Panel */}
        {/* ============================= */}

        <Route
          path="/user"
          element={<MainLayout role="User" />}
        >

          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          {/* User Dashboard */}

          <Route
            path="dashboard"
            element={<UserDashboard />}
          />

          {/* Submit New Idea */}

          <Route
            path="new-idea"
            element={<NewIdea />}
          />

          {/* My Ideas */}

          <Route
            path="my-ideas"
            element={<MyIdeas />}
          />

          {/* View Idea Details */}

          <Route
            path="ideas/:id"
            element={<IdeaDetails />}
          />

          <Route path="accepted" element={<Navigate to="/user/my-ideas?status=Approved" replace />} />
          <Route path="rejected" element={<Navigate to="/user/my-ideas?status=Rejected" replace />} />
          <Route path="on-hold" element={<Navigate to="/user/my-ideas?status=On%20Hold" replace />} />

          {/* Redirect Old Future Scope URL */}

          <Route
            path="future-scope"
            element={
              <Navigate to="/user/my-ideas?status=On%20Hold" replace />
            }
          />

          {/* Collaborations */}

          <Route
            path="collaborations"
            element={
              <UpcomingPage title="Collaborations" />
            }
          />

          {/* Progress Tracking */}

          <Route
            path="progress"
            element={
              <ProgressTracking role="User" />
            }
          />

          {/* AI Chatbot */}

          <Route
            path="chatbot"
            element={
              <AIChatbotLanding />
            }
          />

          {/* Leaderboard */}

          <Route
            path="leaderboard"
            element={
              <Leaderboard role="User" />
            }
          />

          {/* Notifications */}

          <Route
            path="notifications"
            element={
              <UpcomingPage title="Notifications" />
            }
          />

        </Route>

        {/* ============================= */}
        {/* Admin Panel */}
        {/* ============================= */}

        <Route
          path="/admin"
          element={<MainLayout role="Admin" />}
        >

          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          {/* Admin Dashboard */}

          <Route
            path="dashboard"
            element={<AdminDashboard />}
          />

          {/* All Ideas */}

          <Route
            path="all-ideas"
            element={<AllIdeas />}
          />

          {/* View and Edit Idea Details */}

          <Route
            path="ideas/:id"
            element={<IdeaDetails />}
          />

          {/* Pending Reviews */}

          <Route
            path="pending-reviews"
            element={
              <AllIdeas
                title="Pending Reviews"
                fixedStatus="Under Review"
              />
            }
          />

          {/* Approved Ideas */}

          <Route
            path="approved"
            element={
              <AllIdeas
                title="Approved Ideas"
                fixedStatus="Approved"
              />
            }
          />

          {/* Rejected Ideas */}

          <Route
            path="rejected"
            element={
              <AllIdeas
                title="Rejected Ideas"
                fixedStatus="Rejected"
              />
            }
          />

          {/* On Hold Ideas */}

          <Route
            path="on-hold"
            element={
              <AllIdeas
                title="On Hold Ideas"
                fixedStatus="On Hold"
              />
            }
          />

          {/* Redirect Old Future Scope URL */}

          <Route
            path="future-scope"
            element={
              <Navigate to="/admin/on-hold" replace />
            }
          />

          {/* Idea Collaboration */}

          <Route
            path="collaborations"
            element={
              <UpcomingPage title="Idea Collaboration" />
            }
          />

          {/* Implementation Tracking */}

          <Route
            path="progress"
            element={
              <ProgressTracking role="Admin" />
            }
          />

          {/* Business Impact */}

          <Route
            path="business-impact"
            element={
              <UpcomingPage title="Business Impact" />
            }
          />

          {/* User Management */}

          <Route
            path="users"
            element={<OrganizationSettings />}
          />

          {/* Innovation Leaderboard */}

          <Route
            path="leaderboard"
            element={
              <Leaderboard role="Admin" />
            }
          />

          {/* Notifications */}

          <Route
            path="notifications"
            element={
              <UpcomingPage title="Notifications" />
            }
          />

          {/* Audit Trail */}

          <Route
            path="audit"
            element={
              <UpcomingPage title="Audit Trail" />
            }
          />

        </Route>

        {/* ============================= */}
        {/* Invalid URL */}
        {/* ============================= */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>

    </IdeaProvider>
  );
}

export default App;
