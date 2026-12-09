import { NavLink } from "react-router-dom";

import {
  LayoutDashboard,
  Lightbulb,
  Users,
  Bot,
  Trophy,
  FolderKanban,
  RefreshCw
} from "lucide-react";

function Sidebar({ role, isOpen, closeSidebar }) {

  const userMenus = [
    {
      name: "Dashboard",
      path: "/user/dashboard",
      icon: LayoutDashboard
    },
    {
      name: "My Ideas",
      path: "/user/my-ideas",
      icon: Lightbulb
    },
    {
      name: "Re-submitted Ideas",
      path: "/user/resubmitted",
      icon: RefreshCw
    },
    {
      name: "Collabs",
      path: "/user/collaborations",
      icon: Users
    },
    {
      name: "AI Chatbot",
      path: "/user/chatbot",
      icon: Bot
    },
    {
      name: "Leaderboard",
      path: "/user/leaderboard",
      icon: Trophy
    }
    
  ];

  const adminMenus = [
    {
      name: "Dashboard",
      path: "/admin/dashboard",
      icon: LayoutDashboard
    },
    {
      name: "All Ideas",
      path: "/admin/all-ideas",
      icon: Lightbulb
    },
    {
      name: "Collabs",
      path: "/admin/collaborations",
      icon: Users
    },
    {
      name: "Users",
      path: "/admin/users",
      icon: Users
    },
    {
      name: "Projects",
      path: "/admin/projects",
      icon: FolderKanban
    },
    {
      name: "Leaderboard",
      path: "/admin/leaderboard",
      icon: Trophy
    }
  ];

  const menus = role === "Admin"
    ? adminMenus
    : userMenus;

  return (
    <aside className={`sidebar ${isOpen ? "open" : ""}`}>

      <p className="sidebar-heading">
        {role.toUpperCase()} PANEL
      </p>

      <nav>
        {menus.map((menu) => {

          const Icon = menu.icon;

          return (
            <NavLink
              key={menu.path}
              to={menu.path}
              onClick={closeSidebar}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={19} />
              <span>{menu.name}</span>
            </NavLink>
          );
        })}
      </nav>

    </aside>
  );
}

export default Sidebar;
