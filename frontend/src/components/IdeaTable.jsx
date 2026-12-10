import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Filter } from "lucide-react";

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

function IdeaTable({
  ideas,
  showUser = false,
  onView,
  renderProgress,
  renderActions,
  onVisibleCountChange,
}) {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState(null);
  const [filters, setFilters] = useState({});
  const visibleColumns = useMemo(
    () => [
      ...columns.filter(([key]) => showUser || key !== "author"),
      ...(renderActions ? [["actions", "Actions"]] : []),
    ],
    [renderActions, showUser],
  );

  const role = sessionStorage.getItem("role")?.toLowerCase() || "user";
  const filteredIdeas = useMemo(
    () => ideas.filter((idea) => visibleColumns.every(([key]) => {
      const query = (filters[key] || "").trim().toLowerCase();
      if (!query || key === "actions") return true;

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
    [filters, ideas, visibleColumns],
  );

  useEffect(() => {
    onVisibleCountChange?.(filteredIdeas.length);
  }, [filteredIdeas.length, onVisibleCountChange]);

  const handleView = (idea) => {
    if (onView) {
      onView(idea);
      return;
    }
    if (idea.isDraft || idea.status === "Draft") {
      navigate(`/user/new-idea?draftId=${encodeURIComponent(idea.id)}`);
      return;
    }
    navigate(`/${role}/ideas/${encodeURIComponent(idea.id)}`);
  };

  return (
    <>
      <div className="table-wrapper">
        <table className="idea-table">
          <thead>
            <tr>
              {visibleColumns.map(([key, label]) => (
                <th key={key} scope="col">
                  <div className="idea-table-heading">
                    <span>{label}</span>
                    {key !== "actions" && (
                      <button
                        type="button"
                        className={`table-filter-button${filters[key] ? " is-active" : ""}`}
                        aria-label={`Filter by ${label}`}
                        title={`Filter by ${label}`}
                        aria-expanded={activeFilter === key}
                        onClick={() => setActiveFilter(activeFilter === key ? null : key)}
                      >
                        <Filter size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {activeFilter === key && key !== "actions" && (
                    <input
                      className="table-column-filter"
                      type="search"
                      aria-label={`Filter ${label}`}
                      placeholder={`Filter ${label.toLowerCase()}...`}
                      value={filters[key] || ""}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => setFilters((previous) => ({
                        ...previous,
                        [key]: event.target.value,
                      }))}
                    />
                  )}
                </th>
              ))}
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

            {filteredIdeas.map((idea) => {
              const aiScore = idea.score ?? idea.ai_overall ?? null;

              return (
                <tr
                  key={idea.id}
                  className="idea-row-clickable"
                  tabIndex={0}
                  onClick={() => handleView(idea)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleView(idea);
                    }
                  }}
                >
                  <td>{idea.id}</td>
                  <td className="idea-title">{idea.title}</td>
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
