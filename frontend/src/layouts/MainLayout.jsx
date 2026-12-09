import { useState } from "react";
import { Outlet, Navigate } from "react-router-dom";

import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

import "./MainLayout.css";

function MainLayout({ role }) {

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loggedInRole = sessionStorage.getItem("role");

  if (loggedInRole !== role) {
    return <Navigate to="/" replace />;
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