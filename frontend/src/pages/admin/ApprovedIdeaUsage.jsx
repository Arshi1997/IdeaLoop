import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, Pencil, Search } from "lucide-react";
import { addIdeasToProject, fetchIdeas, fetchIdeaUsage, formatApiError, updateIdeaUsage } from "../../api/idealoopApi";

const approvedStatuses = new Set(["Approved", "In Progress", "Delivered"]);

export default function ApprovedIdeaUsage({ projects, projectsLoading, projectsError, selectedProject, onCloseProject }) {
  const [ideas, setIdeas] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const [projectFilter, setProjectFilter] = useState("");
  const [ideaSearch, setIdeaSearch] = useState("");
  const [pickerSearch, setPickerSearch] = useState("");
  const [selectedIdeas, setSelectedIdeas] = useState([]);
  const [projectSaveError, setProjectSaveError] = useState("");
  const [adding, setAdding] = useState(false);
  const projectDialog = useRef(null);
  const usageHeading = useRef(null);
  const editingIdeaId = draft?.id;
  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
  const activeProjectFilter = projectNames.has(projectFilter) ? projectFilter : "";
  const visibleIdeas = ideas?.filter((idea) =>
    (!activeProjectFilter || idea.project_ids.includes(activeProjectFilter)) &&
    `${idea.title} ${idea.id} ${idea.organization}`.toLowerCase().includes(ideaSearch.trim().toLowerCase()));
  const availableIdeas = ideas?.filter((idea) => !idea.project_ids.includes(selectedProject?.id));
  const matchingIdeas = availableIdeas?.filter((idea) =>
    `${idea.title} ${idea.id}`.toLowerCase().includes(pickerSearch.trim().toLowerCase()));

  useEffect(() => {
    if (selectedProject) projectDialog.current.showModal();
  }, [selectedProject]);

  useEffect(() => {
    if (editingIdeaId) usageHeading.current?.focus();
  }, [editingIdeaId]);

  async function saveProjectIdeas(event) {
    event.preventDefault();
    setAdding(true);
    setProjectSaveError("");
    try {
      const rows = await addIdeasToProject(selectedProject.id, selectedIdeas);
      const updated = new Map(rows.map((idea) => [idea.id, idea]));
      setIdeas((current) => current.map((idea) => updated.get(idea.id) ?? idea));
      setNotice(`Added ${rows.length} ${rows.length === 1 ? "idea" : "ideas"} to ${selectedProject.name}.`);
      projectDialog.current.close();
    } catch (error) {
      setProjectSaveError(error.response?.status === 404
        ? "The project or assignment route is unavailable. Refresh after updating the backend."
        : formatApiError(error, "Could not add ideas to the project."));
    } finally {
      setAdding(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const rows = await fetchIdeaUsage(controller.signal);
        if (!controller.signal.aborted) setIdeas(rows);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.response?.status !== 404) throw error;
        const rows = await fetchIdeas("", controller.signal);
        if (controller.signal.aborted) return;
        setUsageUnavailable(true);
        setIdeas(rows.filter((idea) => approvedStatuses.has(idea.status))
          .map((idea) => ({ ...idea, project_ids: [], organization: "" })));
      }
    }
    load().catch((error) => {
      if (!controller.signal.aborted) setLoadError(formatApiError(error, "Could not load approved ideas."));
    });
    return () => controller.abort();
  }, []);

  async function saveUsage(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    try {
      const updated = await updateIdeaUsage(draft.id, {
        project_ids: draft.project_ids.filter((id) => projectNames.has(id)),
        organization: draft.organization,
      });
      setIdeas((current) => current.map((idea) => idea.id === updated.id ? updated : idea));
      setNotice(`Usage saved for ${updated.title}.`);
      setDraft(null);
    } catch (error) {
      setSaveError(formatApiError(error, "Could not save idea usage."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="content-card org-manager-card org-ideas-directory" aria-labelledby="approved-usage-title">
      <div className="section-header">
        <span className="org-section-icon"><ClipboardCheck size={21} aria-hidden="true" /></span>
        <div>
          <h2 id="approved-usage-title">Approved ideas</h2>
          {ideas && <p className="muted-text">{visibleIdeas.length} of {ideas.length} ideas</p>}
        </div>
      </div>
      {usageUnavailable && (
        <p className="org-usage-feedback muted-text" role="status">
          Approved ideas are available. Restart the IdeaPool backend and refresh this page to view or edit saved usage.
        </p>
      )}
      {ideas?.length > 0 && (
        <div className="org-idea-toolbar">
          <label className="field">Find an idea
            <span className="org-idea-search">
              <Search size={17} aria-hidden="true" />
              <input type="search" placeholder="Search by title, ID, or organization"
                value={ideaSearch} onChange={(event) => setIdeaSearch(event.target.value)} />
            </span>
          </label>
          {!usageUnavailable && projects.length > 0 && (
            <label className="field">Project
              <select value={activeProjectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
                <option value="">All projects</option>
                {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {notice && <p className="org-usage-feedback" role="status">{notice}</p>}
      <dialog className="signout-dialog project-ideas-dialog" ref={projectDialog}
        aria-labelledby="add-project-ideas-title"
        onCancel={(event) => { if (adding) event.preventDefault(); }}
        onClose={() => {
          setSelectedIdeas([]);
          setPickerSearch("");
          setProjectSaveError("");
          onCloseProject();
        }}>
        <h2 id="add-project-ideas-title">Add ideas to {selectedProject?.name}</h2>
        <form onSubmit={saveProjectIdeas}>
          {usageUnavailable || loadError ? (
            <p role="alert">{loadError || "Restart the IdeaPool backend and refresh to add ideas."}</p>
          ) : !availableIdeas ? <p role="status">Loading approved ideas…</p> : availableIdeas.length ? (
            <>
            <label className="field project-ideas-search">Find an idea
              <span className="org-idea-search">
                <Search size={17} aria-hidden="true" />
                <input type="search" value={pickerSearch} placeholder="Search by title or ID"
                  onChange={(event) => setPickerSearch(event.target.value)} />
              </span>
            </label>
            <fieldset className="project-ideas-options" disabled={adding}>
              <legend>Select approved ideas</legend>
              {!matchingIdeas.length && <p className="muted-text">No ideas match your search.</p>}
              {matchingIdeas.map((idea) => (
                <label key={idea.id}>
                  <input type="checkbox" checked={selectedIdeas.includes(idea.id)} onChange={(event) => {
                    const { checked } = event.target;
                    setSelectedIdeas((current) => checked ? [...current, idea.id] : current.filter((id) => id !== idea.id));
                  }} />
                  <span>{idea.title}<small className="muted-text">{idea.id} · {idea.status}</small></span>
                </label>
              ))}
            </fieldset>
            </>
          ) : <p>There are no additional approved ideas to add.</p>}
          {projectSaveError && <p className="error-message" role="alert">{projectSaveError}</p>}
          <div className="signout-dialog-actions">
            <button className="secondary-button" type="button" disabled={adding} onClick={() => projectDialog.current.close()}>Cancel</button>
            <button className="primary-button" type="submit" disabled={adding || !selectedIdeas.length}>
              {adding ? "Adding ideas…" : selectedIdeas.length ? `Add ${selectedIdeas.length} ${selectedIdeas.length === 1 ? "idea" : "ideas"}` : "Add selected ideas"}
            </button>
          </div>
        </form>
      </dialog>
      {draft && (
        <form className="org-usage-form" onSubmit={saveUsage}>
          <h3 ref={usageHeading} tabIndex={-1}>Edit usage for {draft.title}</h3>
          <fieldset disabled={saving || projectsLoading || Boolean(projectsError)}>
            <legend>Projects using this idea</legend>
            {projects.length ? (
              <details className="org-usage-dropdown">
                <summary>{draft.project_ids.map((id) => projectNames.get(id)).filter(Boolean).join(", ") || "Select organization projects"}</summary>
                <div className="org-usage-options">
                  {projects.map(({ id, name }) => (
                    <label key={id}>
                      <input type="checkbox" checked={draft.project_ids.includes(id)} onChange={({ target }) => {
                        setDraft((current) => ({
                          ...current,
                          project_ids: target.checked
                            ? [...current.project_ids, id]
                            : current.project_ids.filter((projectId) => projectId !== id),
                        }));
                      }} />
                      {name}
                    </label>
                  ))}
                </div>
              </details>
            ) : <p className="muted-text">Add a project above to link it here.</p>}
            <label className="field">Organization using this idea
              <input value={draft.organization} maxLength={100} placeholder="Organization name"
                onChange={(event) => setDraft({ ...draft, organization: event.target.value })} />
            </label>
          </fieldset>
          {saveError && <p className="error-message" role="alert">{saveError}</p>}
          <div className="org-usage-actions">
            <button className="secondary-button" type="button" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
            <button className="primary-button" type="submit" disabled={saving || projectsLoading || Boolean(projectsError)}>Save usage</button>
          </div>
        </form>
      )}
      {loadError ? <p className="error-message" role="alert">{loadError}</p>
        : !ideas || projectsLoading ? <p className="org-users-empty" role="status">Loading approved ideas…</p>
        : !visibleIdeas.length ? <p className="org-users-empty">
          {ideaSearch.trim() ? "No approved ideas match your search."
            : activeProjectFilter ? "No approved ideas are linked to this project." : "No approved ideas yet."}
        </p>
        : (
          <ul className="org-idea-list" aria-labelledby="approved-usage-title">
            {visibleIdeas.map((idea) => {
              const names = idea.project_ids.map((id) => projectNames.get(id)).filter(Boolean);
              return (
                <li key={idea.id}>
                  <div className="org-idea-identity">
                    <Link to={`/admin/ideas/${encodeURIComponent(idea.id)}`}>{idea.title}</Link>
                    <div>
                      <small className="muted-text">{idea.id}</small>
                      <span className={`status-badge ${idea.status.toLowerCase().replaceAll(" ", "-")}`}>{idea.status}</span>
                    </div>
                  </div>
                  <dl className="org-idea-usage">
                    <div>
                      <dt>Projects</dt>
                      <dd>{projectsError || usageUnavailable ? "Unavailable" : names.length ? (
                        <ul className="org-project-tags">{names.map((name) => <li key={name}>{name}</li>)}</ul>
                      ) : <span className="muted-text">None linked</span>}</dd>
                    </div>
                    <div>
                      <dt>Organization</dt>
                      <dd>{usageUnavailable ? "Unavailable" : idea.organization || <span className="muted-text">Not recorded</span>}</dd>
                    </div>
                  </dl>
                  <button type="button" className="secondary-button org-idea-edit"
                    disabled={usageUnavailable || Boolean(draft) || Boolean(projectsError)}
                    aria-label={`Edit usage for ${idea.title}`}
                    onClick={() => {
                      setDraft(idea);
                      setSaveError("");
                      setNotice("");
                    }}><Pencil size={15} aria-hidden="true" /> Edit usage</button>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
