import {
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import Login from "./pages/common/Login";
import IdeaDetails from "./pages/common/IdeaDetails";

import MainLayout from "./layouts/MainLayout";

import UserDashboard from "./pages/user/UserDashboard";
import NewIdea from "./pages/user/NewIdea";
import MyIdeas from "./pages/user/MyIdeas";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AllIdeas from "./pages/admin/AllIdeas";

import { IdeaProvider } from "./context/IdeaContext";

import "./App.css";

function UpcomingPage({ title }) {

  return (
    <div>
      <div className="page-header">
        <h1>{title}</h1>
      </div>

      <div className="content-card">
        <p>This module will be implemented in the next phase.</p>
      </div>
    </div>
  );
}

function App() {

  return (
    <IdeaProvider>

      <Routes>

        {/* Login */}

        <Route path="/" element={<Login />} />

        {/* User Panel */}

            <Route
      path="ideas/:id"
      element={<IdeaDetails />}
    />

        <Route
          path="/user"
          element={<MainLayout role="User" />}
        >

          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          <Route
            path="dashboard"
            element={<UserDashboard />}
          />

          <Route
            path="new-idea"
            element={<NewIdea />}
          />

          <Route
            path="my-ideas"
            element={<MyIdeas />}
          />

          <Route
            path="accepted"
            element={
              <MyIdeas
                title="Accepted Ideas"
                fixedStatus="Approved"
              />
            }
          />

          <Route
            path="rejected"
            element={
              <MyIdeas
                title="Rejected Ideas"
                fixedStatus="Rejected"
              />
            }
          />

          <Route
            path="future-scope"
            element={
              <MyIdeas
                title="On Hold"
                fixedStatus="On Hold"
              />
            }
          />

          <Route
            path="collaborations"
            element={
              <UpcomingPage title="Collaborations" />
            }
          />

          <Route
            path="progress"
            element={
              <UpcomingPage title="Progress Tracking" />
            }
          />

          <Route
            path="chatbot"
            element={
              <UpcomingPage title="AI Chatbot" />
            }
          />

          <Route
            path="leaderboard"
            element={
              <UpcomingPage title="Innovation Leaderboard" />
            }
          />

          <Route
            path="notifications"
            element={
              <UpcomingPage title="Notifications" />
            }
          />

        </Route>

        {/* Admin Panel */}



        <Route
          path="/admin"
          element={<MainLayout role="Admin" />}
        >

              <Route
        path="ideas/:id"
        element={<IdeaDetails />}
      />
          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          <Route
            path="dashboard"
            element={<AdminDashboard />}
          />

          <Route
            path="all-ideas"
            element={<AllIdeas />}
          />

          <Route
            path="pending-reviews"
            element={
              <AllIdeas
                title="Pending Reviews"
                fixedStatus="Under Review"
              />
            }
          />

          <Route
            path="approved"
            element={
              <AllIdeas
                title="Approved Ideas"
                fixedStatus="Approved"
              />
            }
          />

          <Route
            path="rejected"
            element={
              <AllIdeas
                title="Rejected Ideas"
                fixedStatus="Rejected"
              />
            }
          />

          <Route
            path="on-hold"
            element={
              <AllIdeas
                title="On Hold"
                fixedStatus="On Hold"
              />
            }
          />

          <Route
            path="collaborations"
            element={
              <UpcomingPage title="Idea Collaboration" />
            }
          />

          <Route
            path="progress"
            element={
              <UpcomingPage title="Implementation Tracking" />
            }
          />

          <Route
            path="business-impact"
            element={
              <UpcomingPage title="Business Impact" />
            }
          />

          <Route
            path="users"
            element={
              <UpcomingPage title="User Management" />
            }
          />

          <Route
            path="leaderboard"
            element={
              <UpcomingPage title="Innovation Leaderboard" />
            }
          />

          <Route
            path="notifications"
            element={
              <UpcomingPage title="Notifications" />
            }
          />

          <Route
            path="audit"
            element={
              <UpcomingPage title="Audit Trail" />
            }
          />

        </Route>

        {/* Invalid URL */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>

    </IdeaProvider>
  );
}

export default App;