import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowDownUp, ArrowUp, Filter, X } from "lucide-react";

const columns = [
  ["id", "Idea ID"],
  ["title", "Idea Title"],
  ["author", "Submitted By"],
  ["version", "Version"],
  ["score", "AI Score"],
  ["adminScore", "Admin Score"],
  ["status", "Status"],
  ["progress", "Progress"],
];

const textOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function sortValue(idea, key) {
  return {
    id: idea.id,
    title: idea.title,
    author: idea.submittedBy || idea.submitter,
    version: Number(idea.current_version ?? idea.version ?? 1),
    score: idea.score ?? idea.ai_overall,
    adminScore: idea.adminScore,
    status: idea.status,
    progress: idea.progress_stage,
  }[key];
}

function compareIdeas(first, second, sort) {
  const a = sortValue(first, sort.key);
  const b = sortValue(second, sort.key);
  if (a == null || a === "") return b == null || b === "" ? 0 : 1;
  if (b == null || b === "") return -1;
  const order = typeof a === "number" && typeof b === "number" ? a - b : textOrder.compare(a, b);
  return sort.direction === "ascending" ? order : -order;
}

function IdeaTable({
  ideas,
  showUser = false,
  hideStatusFilter = false,
  renderProgress,
  renderActions,
  onVisibleCountChange,
}) {
  const navigate = useNavigate();
  const filterDialog = useRef(null);
  const filterTitleId = useId();
  const [draftFilters, setDraftFilters] = useState({});
  const [filters, setFilters] = useState({});
  const [sort, setSort] = useState(null);

  function sortBy(key) {
    setSort((previous) => {
      if (previous?.key !== key) return { key, direction: "ascending" };
      return previous.direction === "ascending" ? { key, direction: "descending" } : null;
    });
  }
  const hasStatusFilter = !hideStatusFilter && new Set(ideas.map((idea) => idea.status)).size > 1;
  const filterable = (key) => key !== "actions" && (key !== "status" || hasStatusFilter);
  const visibleColumns = useMemo(
    () => [
      ...columns.filter(([key]) => showUser || key !== "author"),
      ...(renderActions ? [["actions", "Actions"]] : []),
    ],
    [renderActions, showUser],
  );

  const filterFields = visibleColumns.filter(([key]) => filterable(key));
  const activeCount = filterFields.filter(([key]) => filters[key]?.trim()).length;

  const role = sessionStorage.getItem("role")?.toLowerCase() || "user";
  const filteredIdeas = useMemo(
    () => ideas.filter((idea) => visibleColumns.every(([key]) => {
      const query = (filters[key] || "").trim().toLowerCase();
      if (!query || key === "actions" || (key === "status" && !hasStatusFilter)) return true;

      const value = {
        id: idea.id,
        title: idea.title,
        author: idea.submittedBy || idea.submitter,
        version: `V${idea.current_version ?? idea.version ?? 1}`,
        score: idea.score ?? idea.ai_overall ?? "Pending",
        adminScore: idea.adminScore ?? "Pending",
        status: idea.status,
        progress: idea.progress_stage || "Stage not set",
      }[key];

      return String(value ?? "").toLowerCase().includes(query);
    })),
    [filters, hasStatusFilter, ideas, visibleColumns],
  );

  const displayedIdeas = sort ? [...filteredIdeas].sort((a, b) => compareIdeas(a, b, sort)) : filteredIdeas;

  useEffect(() => {
    onVisibleCountChange?.(filteredIdeas.length);
  }, [filteredIdeas.length, onVisibleCountChange]);

  const ideaPath = (idea) => idea.isDraft || idea.status === "Draft"
    ? `/user/new-idea?draftId=${encodeURIComponent(idea.id)}`
    : `/${role}/ideas/${encodeURIComponent(idea.id)}`;

  return (
    <>
      {(ideas.length > 0 || activeCount > 0) && (
        <div className="idea-filter-toolbar">
          <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={() => {
            setDraftFilters({ ...filters });
            filterDialog.current.showModal();
          }}>
            <Filter size={16} aria-hidden="true" /> Filters
            {activeCount > 0 && <span className="idea-filter-count">{activeCount}</span>}
          </button>
        </div>
      )}

      <dialog ref={filterDialog} className="idea-filter-drawer" aria-labelledby={filterTitleId}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX >= bounds.right ||
              event.clientY < bounds.top || event.clientY >= bounds.bottom) {
            event.currentTarget.close();
          }
        }}>
        <form onSubmit={(event) => {
          event.preventDefault();
          setFilters(draftFilters);
          filterDialog.current.close();
        }}>
          <header>
            <h2 id={filterTitleId}><Filter size={18} aria-hidden="true" /> Filter ideas</h2>
            <button type="button" className="icon-button" aria-label="Close filters"
              onClick={() => filterDialog.current.close()}><X size={19} aria-hidden="true" /></button>
          </header>
          <div className="idea-filter-fields">
            {filterFields.map(([key, label]) => (
              <label key={key} className="field">
                {label}
                <input type="search" value={draftFilters[key] || ""} placeholder={`Filter by ${label.toLowerCase()}`}
                  onChange={(event) => setDraftFilters((previous) => ({ ...previous, [key]: event.target.value }))} />
              </label>
            ))}
          </div>
          <footer>
            <button type="button" className="secondary-button" onClick={() => setDraftFilters({})}>Reset</button>
            <button type="submit" className="primary-button">Apply filters</button>
          </footer>
        </form>
      </dialog>

      <div className="table-wrapper">
        <table className="idea-table">
          <thead>
            <tr>
              {visibleColumns.map(([key, label]) => {
                if (key === "actions") return <th key={key} scope="col">{label}</th>;
                const direction = sort?.key === key ? sort.direction : undefined;
                const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowDownUp;
                const nextAction = direction === "descending" ? "Clear sort by" :
                  direction === "ascending" ? "Sort descending by" : "Sort ascending by";
                return (
                  <th key={key} scope="col" aria-sort={direction}>
                    <button type="button" className="idea-sort-button" data-active={Boolean(direction)}
                      aria-label={`${nextAction} ${label}`} title={`${nextAction} ${label}`}
                      onClick={() => sortBy(key)}>
                      {label} <Icon size={15} aria-hidden="true" />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {filteredIdeas.length === 0 && (
              <tr>
                <td colSpan={visibleColumns.length} className="empty-state">
                  {ideas.length ? "No ideas match these column filters." : "No ideas found."}
                </td>
              </tr>
            )}

            {displayedIdeas.map((idea) => {
              const aiScore = idea.score ?? idea.ai_overall ?? null;

              return (
                <tr
                  key={idea.id}
                  className="idea-row-clickable"
                  onClick={(event) => {
                    if (!event.target.closest("a, button, input, select, textarea, label, [role='button']")) {
                      navigate(ideaPath(idea));
                    }
                  }}
                >
                  <td><Link className="idea-row-link" to={ideaPath(idea)}>{idea.id}</Link></td>
                  <td className="idea-title"><Link className="idea-row-link" to={ideaPath(idea)}>{idea.title}</Link></td>
                  {showUser && <td>{idea.submittedBy || idea.submitter || "—"}</td>}
                  <td>V{idea.current_version ?? idea.version ?? 1}</td>
                  <td>{aiScore !== null ? `${aiScore} / 5` : "Pending"}</td>
                  <td>{idea.adminScore != null ? `${idea.adminScore} / 5` : "Pending"}</td>
                  <td>
                    <span
                      className={`status-badge ${(idea.status || "submitted")
                        .toLowerCase()
                        .replaceAll(" ", "-")}`}
                    >
                      {idea.status}
                    </span>
                  </td>
                  <td>
                    {renderProgress?.(idea) ?? (
                      <span>{idea.progress_stage || "Stage not set"}</span>
                    )}
                  </td>
                  {renderActions && (
                    <td onClick={(event) => event.stopPropagation()}>
                      {renderActions(idea)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </>
  );
}

export default IdeaTable;
