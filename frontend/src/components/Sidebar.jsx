import { NavLink } from "react-router-dom";

import {
  LayoutDashboard,
  Lightbulb,
  Users,
  ChartNoAxesCombined,
  Bot,
  Trophy,
  Bell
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
      name: "Progress Tracking",
      path: "/user/progress",
      icon: ChartNoAxesCombined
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
    },
    {
      name: "Notifications",
      path: "/user/notifications",
      icon: Bell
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
      name: "Progress Tracking",
      path: "/admin/progress",
      icon: ChartNoAxesCombined
    },
    {
      name: "Collabs",
      path: "/admin/collaborations",
      icon: Users
    },
    {
      name: "People & Projects",
      path: "/admin/users",
      icon: Users
    },
    {
      name: "Leaderboard",
      path: "/admin/leaderboard",
      icon: Trophy
    },
    {
      name: "Notifications",
      path: "/admin/notifications",
      icon: Bell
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
