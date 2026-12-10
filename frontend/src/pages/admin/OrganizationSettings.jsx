import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownAZ, ArrowUpAZ, FolderKanban, FolderPlus, Pencil, Plus, Save, Search, Trash2, UserPlus, UsersRound, X } from "lucide-react";
import { departmentOptions } from "../../data/ideaOptions";
import ApprovedIdeaUsage from "./ApprovedIdeaUsage";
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
  const [selectedProject, setSelectedProject] = useState(null);
  const [projectEditName, setProjectEditName] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const confirmationDialog = useRef(null);

  function confirmChange(action, type, name, run) {
    setConfirmation({ action, type, name, run });
    confirmationDialog.current.showModal();
  }

  function applyChange() {
    if (!confirmation || saving) return;
    confirmationDialog.current.close();
    void confirmation.run();
  }
  const [userSearch, setUserSearch] = useState("");
  const [descending, setDescending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const refreshOrganization = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      if (view === "projects") {
        setProjects(await fetchOrganizationProjects());
      } else {
        setUsers(await fetchOrganizationUsers());
      }
    } catch (error) {
      setLoadError(formatApiError(error, "Could not load organization data."));
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshOrganization(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshOrganization]);

  const visibleUsers = users.filter((user) =>
    `${user.id} ${user.name} ${user.email} ${user.department} ${user.role}`
      .toLowerCase()
      .includes(userSearch.trim().toLowerCase())
  ).sort((first, second) => (descending ? -1 : 1) * first.name.localeCompare(second.name, undefined, { sensitivity: "base" }));

  const submitUser = async (event) => {
    event.preventDefault();
    const temporaryPassword = "IdeaLoop123";
    setSaving(true);
    try {
      await createOrganizationUser({ ...userForm, password: temporaryPassword });
      setUserForm({ name: "", email: "", department: "" });
      await refreshOrganization();
      try {
        const result = await sendEmail({
          to: userForm.email,
          subject: "Your IdeaPool account",
          body: `Hello ${userForm.name},\n\nYour IdeaPool account is ready.\nEmail: ${userForm.email}\nTemporary password: ${temporaryPassword}\n\nUse the button below to sign in.`,
          action_label: "Sign in to IdeaPool",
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
    <div className={`organization-settings-page ${view === "projects" ? "org-projects-page" : ""}`}>
      <header className="page-header">
        <div>
          <p className="progress-eyebrow">ORGANIZATION · ADMIN TOOLS</p>
          <h1>{view === "projects" ? "Projects" : "Users"}</h1>
          <p>{view === "projects" ? "Manage projects and track where approved ideas are used." : "Create, edit and remove user accounts."}</p>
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
          <div className="section-header"><div className="org-section-icon"><UserPlus size={19} aria-hidden="true" /></div><div><h2>{editingUser ? "Edit User" : "Add a User"}</h2><p className="muted-text">New users receive their temporary password by email.</p></div></div>
          <form onSubmit={(event) => {
            if (!editingUser) return void submitUser(event);
            event.preventDefault();
            confirmChange("edit", "user", editingUser.name, saveUser);
          }} className="org-form-grid org-user-form">
            <label className="field">Username<input id="org-username" value={userForm.name} maxLength={80} required onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
            <label className="field">Work email<input type="email" value={userForm.email} maxLength={120} required disabled={Boolean(editingUser)} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
            <label className="field">Department<select value={userForm.department} required onChange={e=>setUserForm({...userForm,department:e.target.value})}><option value="">Choose department</option>{departmentOptions.map(d=><option key={d}>{d}</option>)}</select></label>
            {editingUser ? (
              <div className="org-submit">
                <button className="secondary-button" type="button" disabled={saving} onClick={() => { setEditingUser(null); setUserForm({ name:"", email:"", department:"" }); }}>Cancel</button>
                <button className="primary-button" type="submit" disabled={saving}>Save changes</button>
              </div>
            ) : <button className="primary-button org-submit" type="submit" disabled={saving}><Plus size={16}/> Add user</button>}
          </form>
        </section>
      ) : null}
      {view === "users" ? (
        <section className="content-card org-manager-card org-directory">
          <div className="org-users-toolbar">
            <div className="org-directory-heading">
              <span className="org-section-icon"><UsersRound size={19} aria-hidden="true" /></span>
              <div><h2>User directory</h2><p>{visibleUsers.length} of {users.length} users</p></div>
            </div>
            <div className="org-user-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" aria-label="Search users" placeholder="Search by ID, username or email"
                value={userSearch} onChange={(event) => setUserSearch(event.target.value)} />
              {userSearch && <button type="button" className="icon-button" aria-label="Clear user search"
                onClick={() => setUserSearch("")}><X size={16} aria-hidden="true" /></button>}
            </div>
          </div>
          {loading ? <p className="org-users-empty" role="status">Loading users?</p> : visibleUsers.length ? (
            <div className="table-wrapper">
              <table className="idea-table org-users-table" aria-label="User directory">
                <thead>
                  <tr>
                    <th scope="col">User ID</th>
                    <th scope="col" aria-sort={descending ? "descending" : "ascending"}>
                      <button type="button" className="org-sort-button" onClick={() => setDescending(!descending)}
                        aria-label={descending ? "Sort username ascending" : "Sort username descending"}>
                        Username {descending ? <ArrowUpAZ size={16} aria-hidden="true" /> : <ArrowDownAZ size={16} aria-hidden="true" />}
                      </button>
                    </th>
                    <th scope="col">Email</th>
                    <th scope="col">Department</th>
                    <th scope="col">Role</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => (
                    <tr key={user.id} className={editingUser?.id === user.id ? "org-user-editing" : undefined}>
                      <td><span className="org-user-id">{user.id}</span></td>
                      <td><div className="org-user-name">
                        <span className="org-avatar" aria-hidden="true">
                          {user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                        </span>
                        <strong>{user.name}</strong>
                      </div></td>
                      <td>{user.email}</td>
                      <td>{user.department || "Department not set"}</td>
                      <td><span className={`org-user-role ${user.role === "Admin" ? "is-admin" : ""}`}>{user.role}</span></td>
                      <td>
                        {!user.is_bootstrap && <div className="org-row-actions">
                          <button type="button" className="icon-button" title={`Edit ${user.name}`} aria-label={`Edit ${user.name}`}
                            disabled={saving} onClick={() => {
                              setEditingUser(user);
                              setUserForm({ name: user.name, email: user.email, department: user.department });
                              document.getElementById("org-username")?.focus();
                            }}><Pencil size={16} aria-hidden="true" /></button>
                          <button type="button" className="icon-button org-delete-user" title={`Delete ${user.name}`}
                            aria-label={`Delete ${user.name}`} disabled={saving} onClick={() => confirmChange("delete", "user", user.name, () => removeUser(user))}>
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="org-users-empty">{userSearch.trim() ? "No matching users. Try another search." : "No user accounts to display."}</p>}
        </section>
      ) : (
        <section className="content-card org-manager-card org-project-directory" aria-labelledby="organization-projects-title">
          <div className="section-header">
            <span className="org-section-icon"><FolderKanban size={21} aria-hidden="true" /></span>
            <h2 id="organization-projects-title">Organization projects</h2>
            {!loading && !loadError && <span className="org-count">{projects.length}</span>}
          </div>
          <form onSubmit={submitProject} className="org-project-form">
            <label className="field">New project name
              <input value={projectName} maxLength={100} placeholder="e.g. Customer portal refresh"
                required onChange={(event) => setProjectName(event.target.value)} />
            </label>
            <button className="primary-button" type="submit" disabled={saving || !projectName.trim()}>
              <Plus size={17} aria-hidden="true" /> Add project
            </button>
          </form>
          {loading ? <p className="org-users-empty" role="status">Loading projects?</p>
            : !projects.length ? <p className="org-users-empty">Add your first project to start linking ideas.</p>
            : (
              <ul className="org-project-cards">
                {projects.map((project) => (
                  <li key={project.id}>
                    <div className="org-project-card-heading">
                      <span className="org-section-icon"><FolderPlus size={18} aria-hidden="true" /></span>
                      {editingProject === project.id ? (
                        <input aria-label="Project name" value={projectEditName} maxLength={100}
                          onChange={(event) => setProjectEditName(event.target.value)} />
                      ) : <h3>{project.name}</h3>}
                    </div>
                    <div className="org-project-card-actions">
                      {editingProject === project.id ? (
                        <>
                          <button type="button" className="secondary-button" disabled={saving}
                            onClick={() => setEditingProject(null)}>Cancel</button>
                          <button type="button" className="primary-button" disabled={saving || !projectEditName.trim()}
                            onClick={() => confirmChange("edit", "project", project.name, () => saveProject(project))}>
                            <Save size={15} aria-hidden="true" /> Save name
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="secondary-button org-project-add-ideas"
                            aria-label={`Add ideas to ${project.name}`} onClick={() => setSelectedProject(project)}>
                            <Plus size={16} aria-hidden="true" /> Add ideas
                          </button>
                          <div className="org-row-actions">
                            <button type="button" className="icon-button" title="Rename project" aria-label={`Rename ${project.name}`}
                              onClick={() => { setEditingProject(project.id); setProjectEditName(project.name); }}>
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <button type="button" className="icon-button org-delete-user" title="Delete project"
                              aria-label={`Delete ${project.name}`} disabled={saving}
                              onClick={() => confirmChange("delete", "project", project.name, () => removeProject(project))}>
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}
      {view === "projects" && <ApprovedIdeaUsage projects={projects} projectsLoading={loading} projectsError={loadError}
        selectedProject={selectedProject} onCloseProject={() => setSelectedProject(null)} />}
      <dialog className="signout-dialog" ref={confirmationDialog}
        aria-labelledby="org-confirm-title" aria-describedby="org-confirm-description"
        onClose={() => setConfirmation(null)}>
        <span className="signout-dialog-icon">
          {confirmation?.action === "delete" ? <Trash2 size={22} aria-hidden="true" /> : <Pencil size={22} aria-hidden="true" />}
        </span>
        <h2 id="org-confirm-title">
          Do you really want to {confirmation?.action} this {confirmation?.type}?
        </h2>
        <p id="org-confirm-description">
          {confirmation?.action === "delete"
            ? <>This will delete <strong>{confirmation.name}</strong>.</>
            : <>Save your changes to <strong>{confirmation?.name}</strong>.</>}
        </p>
        <form method="dialog" className="signout-dialog-actions">
          <button type="submit" className="secondary-button">Cancel</button>
          <button type="button" className={confirmation?.action === "delete" ? "danger-button" : "primary-button"}
            disabled={saving} onClick={applyChange}>{confirmation?.action === "delete" ? "Delete" : "Save changes"}</button>
        </form>
      </dialog>
    </div>
  );
}
