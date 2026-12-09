import { useRef } from "react";
import { Bell, Lightbulb, LogOut, Menu } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

const sessionKeys = ["userId", "name", "email", "role", "department"];

export default function Header({ role, toggleSidebar }) {
  const navigate = useNavigate();
  const dialog = useRef(null);
  const cancelButton = useRef(null);
  const signOutButton = useRef(null);
  const rolePath = `/${role.toLowerCase()}`;

  function openConfirmation() {
    dialog.current.showModal();
    cancelButton.current.focus();
  }

  function signOut() {
    sessionKeys.forEach((key) => sessionStorage.removeItem(key));
    navigate("/", { replace: true });
  }

  return (
    <header className="app-header">
      <div className="header-brand">
        <button type="button" className="icon-button mobile-menu" onClick={toggleSidebar} aria-label="Toggle sidebar">
          <Menu size={22} aria-hidden="true" />
        </button>
        <Link className="header-wordmark" to={`${rolePath}/dashboard`}>
          <span className="header-brand-icon"><Lightbulb size={21} aria-hidden="true" /></span>
          <span className="header-brand-text">
            <strong>IdeaLoop</strong>
            <em>AI Powered ideathon platform</em>
          </span>
        </Link>
      </div>
      <div className="header-actions">
        <Link className="icon-button header-notifications" aria-label="Notifications" title="Notifications"
          to={`${rolePath}/notifications`}>
          <Bell size={19} aria-hidden="true" />
        </Link>
        <button type="button" className="header-signout" ref={signOutButton}
          aria-haspopup="dialog" onClick={openConfirmation}>
          <LogOut size={17} aria-hidden="true" /> Sign out
        </button>
      </div>
      <dialog className="signout-dialog" ref={dialog} aria-labelledby="signout-title"
        aria-describedby="signout-description" onClose={() => signOutButton.current?.focus()}>
        <span className="signout-dialog-icon"><LogOut size={23} aria-hidden="true" /></span>
        <h2 id="signout-title">Do you want to sign out?</h2>
        <p id="signout-description">You’ll return to the IdeaLoop sign-in page.</p>
        <form method="dialog" className="signout-dialog-actions">
          <button ref={cancelButton} className="secondary-button" type="submit">Cancel</button>
          <button className="primary-button" type="button" onClick={signOut}>Sign out</button>
        </form>
      </dialog>
    </header>
  );
}
