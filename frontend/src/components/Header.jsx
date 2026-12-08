import {
  Lightbulb,
  Bell,
  UserCircle,
  Menu,
  LogOut
} from "lucide-react";

import { useNavigate } from "react-router-dom";

function Header({ role, toggleSidebar }) {

  const navigate = useNavigate();

  const handleLogout = () => {
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("email");
    navigate("/", { replace: true });
  };

  return (
    <header className="app-header">

      <div className="header-brand">

        <button
          className="icon-button mobile-menu"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
        >
          <Menu size={24} />
        </button>

        <Lightbulb size={28} color="#2563eb" />

        <h2>IdeaLoop AI</h2>

      </div>

      <div className="header-actions">

        <button
          className="icon-button"
          aria-label="Notifications"
          onClick={() =>
            navigate(`/${role.toLowerCase()}/notifications`)
          }
        >
          <Bell size={21} />
        </button>

        <div className="profile">
          <UserCircle size={26} />
          <span>{role}</span>
        </div>

        <button
          className="icon-button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
        >
          <LogOut size={20} />
        </button>

      </div>

    </header>
  );
}

export default Header;