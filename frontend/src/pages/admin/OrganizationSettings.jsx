import { useCallback, useEffect, useState } from "react";
import { FolderPlus, Pencil, Plus, Search, Trash2, UsersRound, X } from "lucide-react";
import { departmentOptions } from "../../data/ideaOptions";
import "./OrganizationSettings.css";
import {
  createOrganizationProject,
  createOrganizationUser,
  deleteOrganizationProject,
  deleteOrganizationUser,
  fetchOrganizationProjects,
  fetchOrganizationUsers,
  formatApiError,
  sendEmail,
  updateOrganizationProject,
  updateOrganizationUser,
} from "../../api/idealoopApi";

export default function OrganizationSettings({ view = "users" }) {
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [userForm, setUserForm] = useState({ name: "", email: "", department: "" });
  const [projectName, setProjectName] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [projectEditName, setProjectEditName] = useState("");
  const [notice, setNotice] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const refreshOrganization = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [userRows, projectRows] = await Promise.all([
        fetchOrganizationUsers(),
        fetchOrganizationProjects(),
      ]);
      setUsers(userRows);
      setProjects(projectRows);
    } catch (error) {
      setLoadError(formatApiError(error, "Could not load organization data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshOrganization(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshOrganization]);

  const visibleUsers = users.filter((user) =>
    `${user.name} ${user.email} ${user.department} ${user.role}`
      .toLowerCase()
      .includes(userSearch.trim().toLowerCase())
  );

  const submitUser = async (event) => {
    event.preventDefault();
    const temporaryPassword = crypto.randomUUID().replace(/-/g, "");
    setSaving(true);
    try {
      await createOrganizationUser({ ...userForm, password: temporaryPassword });
      setUserForm({ name: "", email: "", department: "" });
      await refreshOrganization();
      try {
        const result = await sendEmail({
          to: userForm.email,
          subject: "Your IdeaLoop account",
          body: `Hello ${userForm.name},\n\nYour IdeaLoop account is ready.\nEmail: ${userForm.email}\nTemporary password: ${temporaryPassword}\n\nUse the button below to sign in.`,
          action_label: "Sign in to IdeaLoop",
          action_url: window.location.origin,
        });
        setNotice(result.sent
          ? `Account created for ${userForm.name}. A temporary password was emailed to them.`
          : `Account created, but the invitation email was not sent (${result.reason || "SMTP is not configured."}). Share this temporary password securely: ${temporaryPassword}`);
      } catch (error) {
        setNotice(`Account created, but the invitation email could not be sent: ${formatApiError(error)} Share this temporary password securely: ${temporaryPassword}`);
      }
    } catch (error) {
      setNotice(formatApiError(error, "Could not create the account."));
    } finally {
      setSaving(false);
    }
  };

  const submitProject = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const project = await createOrganizationProject(projectName);
      setProjectName("");
      setNotice(`${project.name} added to organization projects.`);
      await refreshOrganization();
    } catch (error) {
      setNotice(formatApiError(error, "Could not create the project."));
    } finally {
      setSaving(false);
    }
  };

  const saveUser = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      await updateOrganizationUser(editingUser.id, {
        name: userForm.name,
        department: userForm.department,
      });
      setEditingUser(null);
      setUserForm({ name: "", email: "", department: "" });
      setNotice(`Updated ${userForm.name}.`);
      await refreshOrganization();
    } catch (error) {
      setNotice(formatApiError(error, "Could not update the account."));
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (user) => {
    setSaving(true);
    try {
      await deleteOrganizationUser(user.id);
      setNotice(`Removed ${user.name}.`);
      await refreshOrganization();
    } catch (error) {
      setNotice(formatApiError(error, "Could not remove the account."));
    } finally {
      setSaving(false);
    }
  };

  const saveProject = async (project) => {
    setSaving(true);
    try {
      await updateOrganizationProject(project.id, projectEditName);
      setEditingProject(null);
      setNotice("Project updated.");
      await refreshOrganization();
    } catch (error) {
      setNotice(formatApiError(error, "Could not update the project."));
    } finally {
      setSaving(false);
    }
  };

  const removeProject = async (project) => {
    setSaving(true);
    try {
      await deleteOrganizationProject(project.id);
      setNotice("Project removed.");
      await refreshOrganization();
    } catch (error) {
      setNotice(formatApiError(error, "Could not remove the project."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="organization-settings-page">
      <header className="page-header">
        <div>
          <p className="progress-eyebrow">ORGANIZATION · ADMIN TOOLS</p>
          <h1>{view === "projects" ? "Projects" : "Users"}</h1>
          <p>{view === "projects" ? "Create and maintain organization projects." : "Create, edit and remove user accounts."}</p>
        </div>
      </header>
      {(notice || loadError) && (
        <div className="org-notice" role={loadError ? "alert" : "status"}>
          <span>{notice || loadError}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => { setNotice(""); setLoadError(""); }}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {view === "users" ? (
        <section className="content-card org-manager-card">
          <div className="section-header"><div className="org-section-icon"><UsersRound size={19}/></div><div><h2>{editingUser ? "Edit teammate" : "Add a teammate"}</h2><p className="muted-text">A unique temporary password is generated and emailed when an account is created.</p></div></div>
          <form onSubmit={submitUser} className="org-form-grid">
            <label className="field">Full name<input value={userForm.name} maxLength={80} required onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
            <label className="field">Work email<input type="email" value={userForm.email} maxLength={120} required disabled={Boolean(editingUser)} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
            <label className="field">Department<select value={userForm.department} required onChange={e=>setUserForm({...userForm,department:e.target.value})}><option value="">Choose department</option>{departmentOptions.map(d=><option key={d}>{d}</option>)}</select></label>
            {editingUser ? (
              <div className="org-submit">
                <button className="secondary-button" type="button" disabled={saving} onClick={() => { setEditingUser(null); setUserForm({ name:"", email:"", department:"" }); }}>Cancel</button>
                <button className="primary-button" type="button" disabled={saving} onClick={() => void saveUser()}>Save changes</button>
              </div>
            ) : <button className="primary-button org-submit" type="submit" disabled={saving}><Plus size={16}/> Create account</button>}
          </form>
          <div className="org-users-toolbar">
            <div className="org-list-heading">People with access <span>{users.length}</span></div>
            <label className="org-user-search">
              <Search size={16} aria-hidden="true" />
              <input aria-label="Search users" placeholder="Search name, email or department" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} />
            </label>
          </div>
          {loading ? <p className="org-users-empty">Loading accounts…</p> : visibleUsers.length ? (
            <>
              <div className="org-people-header" aria-hidden="true">
                <span />
                <span>Teammate</span>
                <span>Department</span>
                <span>Role</span>
                <span>Actions</span>
              </div>
              <ul className="org-people-list">
                {visibleUsers.map((user) => (
                  <li key={user.email}>
                    <span className="org-avatar" aria-hidden="true">
                      {user.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                    <span className="org-user-identity">
                      <strong>{user.name}</strong>
                      <small>{user.email}</small>
                    </span>
                    <span className="org-user-department">{user.department || "Department not set"}</span>
                    <span className={`org-user-role ${user.role === "Admin" ? "is-admin" : ""}`}>{user.role}</span>
                    <div className="org-row-actions">
                      {!user.is_bootstrap && (
                        <button type="button" className="icon-button" title={`Edit ${user.name}`} aria-label={`Edit ${user.name}`} onClick={() => { setEditingUser(user); setUserForm({ name:user.name, email:user.email, department:user.department }); }}>
                          <Pencil size={16}/>
                        </button>
                      )}
                      {!user.is_bootstrap && (
                        <button type="button" className="icon-button org-delete-user" title={`Delete ${user.name}`} aria-label={`Delete ${user.name}`} disabled={saving} onClick={() => void removeUser(user)}>
                          <Trash2 size={16}/>
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="org-users-empty">No users match “{userSearch}”. Try another search.</p>}
        </section>
      ) : (
        <section className="content-card org-manager-card">
          <div className="section-header"><div className="org-section-icon"><FolderPlus size={19}/></div><div><h2>Organization projects</h2><p className="muted-text">Ideas can support one or several projects.</p></div></div>
          <form onSubmit={submitProject} className="org-project-form"><label className="field">Project name<input value={projectName} maxLength={100} placeholder="e.g. Customer portal refresh" required onChange={e=>setProjectName(e.target.value)}/></label><button className="primary-button" type="submit" disabled={saving}><Plus size={16}/> Add project</button></form>
          <div className="org-list-heading">Available for ideas <span>{projects.length}</span></div>
          {loading ? <p className="org-users-empty">Loading projects…</p> : (
            <ul className="org-project-list">{projects.map(project=><li key={project.id}><span className="org-project-dot"/><strong>{editingProject === project.id ? <input value={projectEditName} onChange={e=>setProjectEditName(e.target.value)} /> : project.name}</strong>{editingProject === project.id ? <div className="org-row-actions"><button type="button" className="icon-button" title="Save project" disabled={saving} onClick={() => void saveProject(project)}><FolderPlus size={15}/></button></div> : <div className="org-row-actions"><button type="button" className="icon-button" title="Edit project" onClick={() => { setEditingProject(project.id); setProjectEditName(project.name); }}><Pencil size={15}/></button><button type="button" className="icon-button" title="Delete project" disabled={saving} onClick={() => void removeProject(project)}><Trash2 size={15}/></button></div>}</li>)}</ul>
          )}
        </section>
      )}
    </div>
  );
}
