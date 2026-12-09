
import { useState } from "react";

import {
  Eye,
  Pencil,
  Trash2
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import toast from "./toastService";

import { useIdeas } from "../context/IdeaContext";

import DeleteConfirmation from "./DeleteConfirmation";

function IdeaTable({
  ideas,
  showUser = false,
  onView
}) {

  const navigate = useNavigate();

  const {
    deleteIdea,
    canDeleteIdea,
    canEditIdea
  } = useIdeas();

  const [selectedIdea, setSelectedIdea] =
    useState(null);

  const role = sessionStorage
    .getItem("role")
    ?.toLowerCase();

  const handleView = (idea) => {

    if (onView) {
      onView(idea);
      return;
    }

    navigate(`/${role}/ideas/${idea.id}`);

  };

  const handleEdit = (idea) => {
    navigate(`/${role}/ideas/${idea.id}?edit=true`);
  };

  const handleDelete = (idea) => {

    setSelectedIdea(idea);

  };

  const confirmDelete = () => {

    if (!selectedIdea) {
      return;
    }

    const deleted = deleteIdea(selectedIdea.id);

    if (deleted) {

      toast.success("Idea deleted successfully!");

    } else {

      toast.error("Unable to delete this idea.");

    }

    setSelectedIdea(null);

  };

  return (
    <>

      <div className="table-wrapper">

        <table className="idea-table">

          <thead>

            <tr>

              <th>Idea ID</th>

              <th>Idea Title</th>

              {showUser && (
                <th>Submitted By</th>
              )}

              <th>Version</th>

              <th>AI Score</th>

              <th>Admin Score</th>

              <th>Status</th>

              <th>Progress</th>

              <th>Actions</th>

            </tr>

          </thead>

          <tbody>

            {ideas.length === 0 && (

              <tr>

                <td
                  colSpan={showUser ? 9 : 8}
                  className="empty-state"
                >
                  No ideas found.
                </td>

              </tr>

            )}

            {ideas.map((idea) => (

              <tr key={idea.id}>

                <td>{idea.id}</td>

                <td className="idea-title">
                  {idea.title}
                </td>

                {showUser && (
                  <td>{idea.submittedBy}</td>
                )}

                <td>V{idea.version}</td>

                <td>
                  {idea.score ?? "Pending"}
                </td>

                <td>
                  {idea.adminScore ?? "Pending"}
                </td>

                <td>

                  <span
                    className={`status-badge ${
                      idea.status
                        .toLowerCase()
                        .replaceAll(" ", "-")
                    }`}
                  >
                    {idea.status}
                  </span>

                </td>

                <td>

                  <div className="table-progress">

                    <div
                      className="progress-fill"
                      style={{
                        width: `${idea.progress ?? 0}%`
                      }}
                    />

                  </div>

                  <small>
                    {idea.progress ?? 0}%
                  </small>

                </td>

                <td>

                  <div className="table-actions">

                    {/* View Idea */}

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => handleView(idea)}
                      title="View Idea"
                    >
                      <Eye size={16} />
                      View
                    </button>

                    {canEditIdea(idea) && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleEdit(idea)}
                        title="Edit Draft"
                        aria-label={`Edit ${idea.title}`}
                      >
                        <Pencil size={16} />
                        Edit
                      </button>
                    )}

                    {/* Delete Idea */}

                    {canDeleteIdea(idea) && (

                      <button
                        type="button"
                        className="delete-icon-button"
                        title="Delete Idea"
                        aria-label={`Delete ${idea.title}`}
                        onClick={() =>
                          handleDelete(idea)
                        }
                      >
                        <Trash2 size={17} />
                      </button>

                    )}

                  </div>

                </td>

              </tr>

            ))}

          </tbody>

        </table>

      </div>

      {/* Delete Confirmation Modal */}

      {selectedIdea && (

        <DeleteConfirmation
          idea={selectedIdea}
          onConfirm={confirmDelete}
          onCancel={() => setSelectedIdea(null)}
        />

      )}

    </>
  );
}

export default IdeaTable;
