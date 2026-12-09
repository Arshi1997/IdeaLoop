import { useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import { getSessionActor } from "../../api/idealoopApi";

function ProgressPage() {
  const navigate = useNavigate();
  const { backendIdeas, loading, error, refreshIdeas } = useIdeas();
  const { uiRole } = getSessionActor();
  const prefix = uiRole === "Admin" ? "/admin" : "/user";

  const executionIdeas = backendIdeas.filter((idea) =>
    ["Approved", "In Progress", "Delivered"].includes(idea.status)
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Implementation & Progress Tracking</h1>
          <p>Track milestones, status updates, and delivery across approved ideas.</p>
        </div>
        <button className="secondary-button" onClick={refreshIdeas} disabled={loading}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card">
        <div className="section-header">
          <h2>Approved & Active Ideas ({executionIdeas.length})</h2>
        </div>

        <IdeaTable
          ideas={executionIdeas}
          showUser={true}
          onView={(idea) => navigate(`${prefix}/ideas/${encodeURIComponent(idea.id)}`)}
        />
      </section>
    </div>
  );
}

export default ProgressPage;
