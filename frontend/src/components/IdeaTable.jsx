import { Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

function IdeaTable({
  ideas,
  showUser = false,
  onView
}) {

  const navigate = useNavigate();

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

  return (
    <div className="table-wrapper">

      <table className="idea-table">

        <thead>
          <tr>
            <th>Idea ID</th>
            <th>Idea Title</th>

            {showUser && <th>Submitted By</th>}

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

              <td>{idea.score ?? "Pending"}</td>

              <td>{idea.adminScore ?? "Pending"}</td>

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

                <button
                  className="secondary-button"
                  onClick={() => handleView(idea)}
                  title="View Idea"
                >
                  <Eye size={16} />
                  View
                </button>

              </td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}

export default IdeaTable;