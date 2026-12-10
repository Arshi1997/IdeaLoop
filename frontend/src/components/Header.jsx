import { useEffect, useRef, useState } from "react";
import { Bell, Lightbulb, LogOut, Menu, Moon, Sun } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import BrandWordmark from "./BrandWordmark";
import { fetchNotifications } from "../api/idealoopApi";
import { getUnreadNotificationCount, READ_EVENT } from "../api/notificationState";
import { saveTheme } from "../theme";

const sessionKeys = ["userId", "name", "email", "role", "department"];

export default function Header({ role, toggleSidebar }) {
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  const nextTheme = theme === "dark" ? "light" : "dark";
  const themeLabel = `Switch to ${nextTheme} mode`;
  const dialog = useRef(null);
  const cancelButton = useRef(null);
  const signOutButton = useRef(null);
  const [notificationCount, setNotificationCount] = useState(0);
  const notificationsRef = useRef([]);
  const displayName = sessionStorage.getItem("name") || sessionStorage.getItem("email") || "User";
  const rolePath = `/${role.toLowerCase()}`;

  function openConfirmation() {
    dialog.current.showModal();
    cancelButton.current.focus();
  }

  function signOut() {
    sessionKeys.forEach((key) => sessionStorage.removeItem(key));
    navigate("/", { replace: true });
  }

  useEffect(() => {
    let active = true;
    const loadCount = async () => {
      try {
        const items = await fetchNotifications(100);
        if (active) {
          notificationsRef.current = Array.isArray(items) ? items : [];
          setNotificationCount(getUnreadNotificationCount(notificationsRef.current));
        }
      } catch {
        if (active) {
          notificationsRef.current = [];
          setNotificationCount(0);
        }
      }
    };
    const updateReadCount = () => {
      setNotificationCount(getUnreadNotificationCount(notificationsRef.current));
    };
    loadCount();
    const timer = window.setInterval(loadCount, 15000);
    window.addEventListener(READ_EVENT, updateReadCount);
    window.addEventListener("storage", updateReadCount);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(READ_EVENT, updateReadCount);
      window.removeEventListener("storage", updateReadCount);
    };
  }, [role]);

  return (
    <header className="app-header">
      <div className="header-brand">
        <button type="button" className="icon-button mobile-menu" onClick={toggleSidebar} aria-label="Toggle sidebar">
          <Menu size={22} aria-hidden="true" />
        </button>
        <Link className="header-wordmark" to={`${rolePath}/dashboard`}>
          <span className="header-brand-icon"><Lightbulb size={21} aria-hidden="true" /></span>
          <span className="header-brand-text">
            <strong><BrandWordmark /></strong>
            <em>AI Powered ideathon platform</em>
          </span>
        </Link>
      </div>
      <div className="header-actions">
        <button type="button" className="header-theme" aria-label={themeLabel} title={themeLabel}
          onClick={() => {
            saveTheme(nextTheme);
            setTheme(nextTheme);
          }}>
          {nextTheme === "dark" ? <Moon size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}
        </button>
        <Link className="icon-button header-notifications" aria-label="Notifications" title="Notifications"
          to={`${rolePath}/notifications`}>
          <Bell size={19} aria-hidden="true" />
          {notificationCount > 0 && <span className="notification-count">{notificationCount > 99 ? "99+" : notificationCount}</span>}
        </Link>
        <span className="header-username">{displayName}</span>
        <button type="button" className="header-signout" ref={signOutButton}
          aria-haspopup="dialog" aria-label="Sign out" onClick={openConfirmation}>
          <LogOut size={17} aria-hidden="true" /> <span>Sign out</span>
        </button>
      </div>
      <dialog className="signout-dialog" ref={dialog} aria-labelledby="signout-title"
        aria-describedby="signout-description" onClose={() => signOutButton.current?.focus()}>
        <span className="signout-dialog-icon"><LogOut size={23} aria-hidden="true" /></span>
        <h2 id="signout-title">Do you want to sign out?</h2>
        <p id="signout-description">You’ll return to the IdeaPool sign-in page.</p>
        <form method="dialog" className="signout-dialog-actions">
          <button ref={cancelButton} className="secondary-button" type="submit">Cancel</button>
          <button className="primary-button" type="button" onClick={signOut}>Sign out</button>
        </form>
      </dialog>
    </header>
  );
}
