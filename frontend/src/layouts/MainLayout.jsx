import { useEffect, useState } from "react";
import { Outlet, Navigate } from "react-router-dom";

import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

import { clearSession, formatApiError, validateAccountSession } from "../api/idealoopApi";
import "./MainLayout.css";

function MainLayout({ role }) {

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loggedInRole = sessionStorage.getItem("role");
  const userId = sessionStorage.getItem("userId");
  const email = sessionStorage.getItem("email");
  const [sessionCheck, setSessionCheck] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const sessionKey = `${userId}:${email}:${loggedInRole}`;

  useEffect(() => {
    if (loggedInRole !== role || !userId || !email) return;
    const controller = new AbortController();
    validateAccountSession(controller.signal).then(() => {
      if (!controller.signal.aborted) setSessionCheck({ sessionKey, attempt, verified: true });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error.response?.status === 401) {
        clearSession();
        setSessionCheck({ sessionKey, attempt, expired: true });
      } else {
        setSessionCheck({ sessionKey, attempt, error: formatApiError(error, "Could not verify your session. Try again.") });
      }
    });
    return () => controller.abort();
  }, [attempt, email, loggedInRole, role, sessionKey, userId]);

  if (loggedInRole !== role || !userId || !email || sessionCheck?.expired) {
    return <Navigate to="/" replace />;
  }

  if (sessionCheck?.sessionKey !== sessionKey || sessionCheck.attempt !== attempt || !sessionCheck.verified) {
    const error = sessionCheck?.attempt === attempt && sessionCheck?.sessionKey === sessionKey ? sessionCheck.error : null;
    return (
      <main className="main-content">
        <section className="content-card">
          {error ? (
            <>
              <p className="error-message" role="alert">{error}</p>
              <button type="button" className="secondary-button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
            </>
          ) : <p role="status">Checking your session?</p>}
        </section>
      </main>
    );
  }

  return (
    <div className="application">

      <Header
        role={role}
        toggleSidebar={() =>
          setSidebarOpen(!sidebarOpen)
        }
      />

      <div className="app-layout">

        {sidebarOpen && (
          <button
            className="sidebar-overlay"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <Sidebar
          role={role}
          isOpen={sidebarOpen}
          closeSidebar={() => setSidebarOpen(false)}
        />

        <main className="main-content">
          <Outlet />
        </main>

      </div>

    </div>
  );
}

export default MainLayout;