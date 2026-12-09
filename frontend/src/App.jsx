import { Routes, Route, Navigate } from "react-router-dom";

// Common Pages
import Login from "./pages/common/Login";
import IdeaDetails from "./pages/common/IdeaDetails";
import CollaborationsPage from "./pages/common/CollaborationsPage";
import ProgressPage from "./pages/common/ProgressPage";
import BusinessImpactPage from "./pages/common/BusinessImpactPage";
import NotificationsPage from "./pages/common/NotificationsPage";
import AuditTrailPage from "./pages/common/AuditTrailPage";
import ChatbotPage from "./pages/common/ChatbotPage";
import Leaderboard from "./pages/common/Leaderboard";
import OrganizationSettings from "./pages/admin/OrganizationSettings";

// Custom Toast
import { Toaster } from "./components/toast";

// Layout
import MainLayout from "./layouts/MainLayout";

// User Pages
import UserDashboard from "./pages/user/UserDashboard";
import NewIdea from "./pages/user/NewIdea";
import MyIdeas from "./pages/user/MyIdeas";

// Admin Pages
import AdminDashboard from "./pages/admin/AdminDashboard";
import AllIdeas from "./pages/admin/AllIdeas";

// Context
import { IdeaProvider } from "./context/IdeaContext";

// Styles
import "./App.css";

function App() {
  return (
    <IdeaProvider>
      <Toaster />

      <Routes>
        {/* Login */}
        <Route path="/" element={<Login />} />

        {/* User Panel */}
        <Route path="/user" element={<MainLayout role="User" />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<UserDashboard />} />
          <Route path="new-idea" element={<NewIdea />} />
          <Route path="my-ideas" element={<MyIdeas />} />
          <Route path="ideas/:id" element={<IdeaDetails />} />
          <Route
            path="accepted"
            element={
              <MyIdeas
                title="Accepted & Active Ideas"
                fixedStatus={["Approved", "In Progress", "Delivered"]}
              />
            }
          />
          <Route
            path="needs-revision"
            element={<MyIdeas title="Needs Revision" fixedStatus="Needs Revision" />}
          />
          <Route
            path="rejected"
            element={<Navigate to="/user/needs-revision" replace />}
          />
          <Route
            path="on-hold"
            element={<MyIdeas title="On Hold (Parked)" fixedStatus="Parked" />}
          />
          <Route
            path="future-scope"
            element={<Navigate to="/user/on-hold" replace />}
          />
          <Route path="collaborations" element={<CollaborationsPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="chatbot" element={<ChatbotPage />} />
          <Route path="leaderboard" element={<Leaderboard role="User" />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>

        {/* Admin Panel */}
        <Route path="/admin" element={<MainLayout role="Admin" />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="all-ideas" element={<AllIdeas />} />
          <Route path="ideas/:id" element={<IdeaDetails />} />
          <Route
            path="pending-reviews"
            element={
              <AllIdeas
                title="Pending Reviews"
                fixedStatus={["Submitted", "Under Review"]}
              />
            }
          />
          <Route
            path="approved"
            element={
              <AllIdeas
                title="Approved & Active Ideas"
                fixedStatus={["Approved", "In Progress", "Delivered"]}
              />
            }
          />
          <Route
            path="needs-revision"
            element={<AllIdeas title="Needs Revision" fixedStatus="Needs Revision" />}
          />
          <Route
            path="rejected"
            element={<Navigate to="/admin/needs-revision" replace />}
          />
          <Route
            path="on-hold"
            element={<AllIdeas title="On Hold (Parked)" fixedStatus="Parked" />}
          />
          <Route
            path="future-scope"
            element={<Navigate to="/admin/on-hold" replace />}
          />
          <Route path="collaborations" element={<CollaborationsPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="business-impact" element={<BusinessImpactPage />} />
          <Route path="users" element={<OrganizationSettings />} />
          <Route path="leaderboard" element={<Leaderboard role="Admin" />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="audit" element={<AuditTrailPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </IdeaProvider>
  );
}

export default App;
