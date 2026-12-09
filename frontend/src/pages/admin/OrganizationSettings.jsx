import { useState } from "react";
import { FolderPlus, Pencil, Plus, Search, Trash2, UsersRound, X } from "lucide-react";
import { useIdeas } from "../../context/IdeaContext";
import { departmentOptions } from "../../data/ideaOptions";
import "./OrganizationSettings.css";
import { sendEmail } from "../../api/idealoopApi";

export default function OrganizationSettings({ view = "users" }) {
  const { users, projects, addUser, addProject, updateUser, deleteUser, updateProject, deleteProject } = useIdeas();
  const [userForm, setUserForm] = useState({ name: "", email: "", department: "", password: "demo1234" });
  const [projectName, setProjectName] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [projectEditName, setProjectEditName] = useState("");
  const [notice, setNotice] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const visibleUsers = users.filter((user) =>
    `${user.name} ${user.email} ${user.department} ${user.role}`
      .toLowerCase()
      .includes(userSearch.trim().toLowerCase())
  );

  const submitUser = (event) => {
    event.preventDefault();
    const ok = addUser(userForm);
    setNotice(ok ? `Account created for ${userForm.name}. They can now sign in.` : "That email is already registered.");
    if (ok) {
      setUserForm({ name: "", email: "", department: "", password: "demo1234" });
      void sendEmail({
        to: userForm.email,
        subject: "Your IdeaLoop account",
        body: `Hello ${userForm.name},\n\nYour IdeaLoop account is ready.\nEmail: ${userForm.email}\nTemporary password: demo1234\n\nUse the button below to sign in.`,
        action_label: "Sign in to IdeaLoop",
        action_url: window.location.origin,
      }).catch(() => {});
    }
  };

  const submitProject = (event) => {
    event.preventDefault();
    const ok = addProject(projectName);
    setNotice(ok ? `${projectName.trim()} added to organization projects.` : "Enter a unique project name.");
    if (ok) setProjectName("");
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
      {notice && (
        <div className="org-notice" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {view === "users" ? (
        <section className="content-card org-manager-card">
          <div className="section-header"><div className="org-section-icon"><UsersRound size={19}/></div><div><h2>{editingUser ? "Edit teammate" : "Add a teammate"}</h2><p className="muted-text">Temporary password: demo1234</p></div></div>
          <form onSubmit={submitUser} className="org-form-grid">
            <label className="field">Full name<input value={userForm.name} maxLength={80} required onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
            <label className="field">Work email<input type="email" value={userForm.email} maxLength={120} required onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
            <label className="field">Department<select value={userForm.department} required onChange={e=>setUserForm({...userForm,department:e.target.value})}><option value="">Choose department</option>{departmentOptions.map(d=><option key={d}>{d}</option>)}</select></label>
            <label className="field">Temporary password<input type="text" value={userForm.password} readOnly /></label>
            {editingUser ? (
              <div className="org-submit">
                <button className="secondary-button" type="button" onClick={() => { setEditingUser(null); setUserForm({ name:"", email:"", department:"", password:"demo1234" }); }}>Cancel</button>
                <button className="primary-button" type="button" onClick={() => {
                  if (updateUser(editingUser.email, userForm)) {
                    setNotice(`Updated ${userForm.name}.`);
                    setEditingUser(null);
                    setUserForm({ name:"", email:"", department:"", password:"demo1234" });
                  }
                }}>Save changes</button>
              </div>
            ) : <button className="primary-button org-submit" type="submit"><Plus size={16}/> Create account</button>}
          </form>
          <div className="org-users-toolbar">
            <div className="org-list-heading">People with access <span>{users.length}</span></div>
            <label className="org-user-search">
              <Search size={16} aria-hidden="true" />
              <input aria-label="Search users" placeholder="Search name, email or department" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} />
            </label>
          </div>
          {visibleUsers.length ? (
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
                      <button type="button" className="icon-button" title={`Edit ${user.name}`} aria-label={`Edit ${user.name}`} onClick={() => { setEditingUser(user); setUserForm({ name:user.name, email:user.email, department:user.department, password:user.password || "demo1234" }); }}>
                        <Pencil size={16}/>
                      </button>
                      {user.role !== "Admin" && (
                        <button type="button" className="icon-button org-delete-user" title={`Delete ${user.name}`} aria-label={`Delete ${user.name}`} onClick={() => { if (deleteUser(user.email)) setNotice(`Removed ${user.name}.`); }}>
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
          <form onSubmit={submitProject} className="org-project-form"><label className="field">Project name<input value={projectName} maxLength={100} placeholder="e.g. Customer portal refresh" required onChange={e=>setProjectName(e.target.value)}/></label><button className="primary-button" type="submit"><Plus size={16}/> Add project</button></form>
          <div className="org-list-heading">Available for ideas <span>{projects.length}</span></div>
          <ul className="org-project-list">{projects.map(project=><li key={project}><span className="org-project-dot"/><strong>{editingProject === project ? <input value={projectEditName} onChange={e=>setProjectEditName(e.target.value)} /> : project}</strong>{editingProject === project ? <div className="org-row-actions"><button type="button" className="icon-button" title="Save project" onClick={() => { if (updateProject(project, projectEditName)) { setEditingProject(null); setNotice("Project updated."); } }}><FolderPlus size={15}/></button></div> : <div className="org-row-actions"><button type="button" className="icon-button" title="Edit project" onClick={() => { setEditingProject(project); setProjectEditName(project); }}><Pencil size={15}/></button><button type="button" className="icon-button" title="Delete project" onClick={() => { if (deleteProject(project)) setNotice("Project removed."); }}><Trash2 size={15}/></button></div>}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
