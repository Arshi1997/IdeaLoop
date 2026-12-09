import { useState } from "react";
import { FolderPlus, Plus, UsersRound } from "lucide-react";
import { useIdeas } from "../../context/IdeaContext";
import { departmentOptions } from "../../data/ideaOptions";
import "./OrganizationSettings.css";

export default function OrganizationSettings() {
  const { users, projects, addUser, addProject } = useIdeas();
  const [userForm, setUserForm] = useState({ name: "", email: "", department: "", password: "" });
  const [projectName, setProjectName] = useState("");
  const [notice, setNotice] = useState("");

  const submitUser = (event) => {
    event.preventDefault();
    const ok = addUser(userForm);
    setNotice(ok ? `Account created for ${userForm.name}. They can now sign in.` : "That email is already registered.");
    if (ok) setUserForm({ name: "", email: "", department: "", password: "" });
  };

  const submitProject = (event) => {
    event.preventDefault();
    const ok = addProject(projectName);
    setNotice(ok ? `${projectName.trim()} added to organization projects.` : "Enter a unique project name.");
    if (ok) setProjectName("");
  };

  return (
    <div className="organization-settings-page">
      <header className="page-header"><div><p className="progress-eyebrow">ORGANIZATION · ADMIN TOOLS</p><h1>People & projects</h1><p>Manage who can join IdeaLoop and which organization projects ideas can support.</p></div></header>
      {notice && <p className="org-notice" role="status">{notice}</p>}
      <div className="organization-settings-grid">
        <section className="content-card org-manager-card">
          <div className="section-header"><div className="org-section-icon"><UsersRound size={19}/></div><div><h2>Add a teammate</h2><p className="muted-text">Only admins can create app accounts.</p></div></div>
          <form onSubmit={submitUser} className="org-form-grid">
            <label className="field">Full name<input value={userForm.name} maxLength={80} required onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
            <label className="field">Work email<input type="email" value={userForm.email} maxLength={120} required onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
            <label className="field">Department<select value={userForm.department} required onChange={e=>setUserForm({...userForm,department:e.target.value})}><option value="">Choose department</option>{departmentOptions.map(d=><option key={d}>{d}</option>)}</select></label>
            <label className="field">Temporary password<input type="password" value={userForm.password} minLength={6} maxLength={64} required onChange={e=>setUserForm({...userForm,password:e.target.value})}/></label>
            <button className="primary-button org-submit" type="submit"><Plus size={16}/> Create account</button>
          </form>
          <div className="org-list-heading">People with access <span>{users.length}</span></div>
          <ul className="org-people-list">{users.map(user=><li key={user.email}><span className="org-avatar">{user.name.split(" ").map(part=>part[0]).slice(0,2).join("").toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.department} · {user.role}</small></span></li>)}</ul>
        </section>

        <section className="content-card org-manager-card">
          <div className="section-header"><div className="org-section-icon"><FolderPlus size={19}/></div><div><h2>Organization projects</h2><p className="muted-text">Ideas can support one or several projects.</p></div></div>
          <form onSubmit={submitProject} className="org-project-form"><label className="field">Project name<input value={projectName} maxLength={100} placeholder="e.g. Customer portal refresh" required onChange={e=>setProjectName(e.target.value)}/></label><button className="primary-button" type="submit"><Plus size={16}/> Add project</button></form>
          <div className="org-list-heading">Available for ideas <span>{projects.length}</span></div>
          <ul className="org-project-list">{projects.map(project=><li key={project}><span className="org-project-dot"/><strong>{project}</strong></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
