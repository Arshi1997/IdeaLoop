import { NavLink } from "react-router-dom";

import {
  LayoutDashboard,
  PlusCircle,
  Lightbulb,
  CheckCircle,
  XCircle,
  Users,
  Clock,
  ChartNoAxesCombined,
  Bot,
  Trophy,
  Bell,
  ClipboardCheck,
  History
} from "lucide-react";

function Sidebar({ role, isOpen, closeSidebar }) {

  const userMenus = [
    {
      name: "Dashboard",
      path: "/user/dashboard",
      icon: LayoutDashboard
    },
    {
      name: "New Idea",
      path: "/user/new-idea",
      icon: PlusCircle
    },
    {
      name: "My Ideas",
      path: "/user/my-ideas",
      icon: Lightbulb
    },
    {
      name: "Accepted Ideas",
      path: "/user/accepted",
      icon: CheckCircle
    },
    {
      name: "Needs Revision",
      path: "/user/needs-revision",
      icon: XCircle
    },
    {
      name: "Collaborations",
      path: "/user/collaborations",
      icon: Users
    },
    {
      name: "On Hold",
      path: "/user/on-hold",
      icon: Clock
    },
    {
      name: "Progress Tracking",
      path: "/user/progress",
      icon: ChartNoAxesCombined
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
      name: "Pending Reviews",
      path: "/admin/pending-reviews",
      icon: ClipboardCheck
    },
    {
      name: "Approved Ideas",
      path: "/admin/approved",
      icon: CheckCircle
    },
    {
      name: "Needs Revision",
      path: "/admin/needs-revision",
      icon: XCircle
    },
    {
      name: "Collaborations",
      path: "/admin/collaborations",
      icon: Users
    },
    {
      name: "On Hold",
      path: "/admin/on-hold",
      icon: Clock
    },
    {
      name: "Implementation",
      path: "/admin/progress",
      icon: ChartNoAxesCombined
    },
    {
      name: "Business Impact",
      path: "/admin/business-impact",
      icon: ChartNoAxesCombined
    },
    {
      name: "User Management",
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
    },
    {
      name: "Audit Trail",
      path: "/admin/audit",
      icon: History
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