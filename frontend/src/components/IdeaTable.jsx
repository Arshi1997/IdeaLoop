import { useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import toast from "./toast";
import { useIdeas } from "../context/IdeaContext";
import { formatApiError } from "../api/idealoopApi";
import DeleteConfirmation from "./DeleteConfirmation";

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

function IdeaTable({ ideas, showUser = false, onView, renderProgress, renderActions }) {
  const navigate = useNavigate();
  const { deleteIdea, canDeleteIdea, canEditIdea } = useIdeas();
  const [selectedIdea, setSelectedIdea] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const visibleColumns = columns.filter(([key]) => showUser || key !== "author");

  const role = sessionStorage.getItem("role")?.toLowerCase() || "user";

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

  const confirmDelete = async () => {
    if (!selectedIdea || deleting) {
      return;
    }
    setDeleting(true);
    try {
      const deleted = await deleteIdea(selectedIdea.id);
      if (deleted) {
        toast.success("Idea deleted successfully!");
      } else {
        toast.error("Unable to delete this idea.");
      }
    } catch (err) {
      toast.error(formatApiError(err, "Unable to delete this idea."));
    } finally {
      setDeleting(false);
      setSelectedIdea(null);
    }
  };

  return (
    <>
      <div className="table-wrapper">
        <table className="idea-table">
          <thead>
            <tr>
              {visibleColumns.map(([key, label]) => (
                <th key={key} scope="col">
                  {label}
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {ideas.length === 0 && (
              <tr>
                <td colSpan={visibleColumns.length + 1} className="empty-state">
                  No ideas found.
                </td>
              </tr>
            )}

            {ideas.map((idea) => {
              const aiScore = idea.score ?? idea.ai_overall ?? null;

              return (
                <tr key={idea.id}>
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
                    {renderProgress?.(idea) ?? <>
                    <div className="table-progress">
                      <div
                        className="progress-fill"
                        style={{ width: `${idea.progress ?? 0}%` }}
                      />
                    </div>
                    <small>{idea.progress ?? 0}%{idea.progress_stage && ` ? ${idea.progress_stage}`}</small>
                    </>}
                  </td>
                  <td>
                    <div className="table-actions">
                      {canEditIdea(idea) && (
                        <button type="button" className="secondary-button" onClick={() => navigate(`/user/new-idea?draftId=${encodeURIComponent(idea.id)}`)} title="Edit Draft" aria-label={`Edit ${idea.title}`}>
                          <Pencil size={16} /> Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleView(idea)}
                        title="View Idea"
                      >
                        <Eye size={16} />
                        {idea.isDraft ? "View Draft" : "View"}
                      </button>

                      {renderActions?.(idea)}
                      {canDeleteIdea(idea) && (
                        <button
                          type="button"
                          className="delete-icon-button"
                          title="Delete Idea"
                          aria-label={`Delete ${idea.title}`}
                          onClick={() => setSelectedIdea(idea)}
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedIdea && (
        <DeleteConfirmation
          busy={deleting}
          idea={selectedIdea}
          onConfirm={confirmDelete}
          onCancel={() => !deleting && setSelectedIdea(null)}
        />
      )}
    </>
  );
}

export default IdeaTable;
