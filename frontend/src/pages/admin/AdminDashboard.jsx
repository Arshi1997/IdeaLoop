import { useNavigate } from "react-router-dom";

import IdeaTable from "../../components/IdeaTable";
import StatusOverview from "../../components/StatusOverview";
import { useIdeas } from "../../context/IdeaContext";

function AdminDashboard() {

  const { ideas } = useIdeas();
  const navigate = useNavigate();

  const pendingIdeas = ideas.filter(
    (idea) => idea.status === "Under Review"
  );

  return (
    <div>

      <div className="page-header">

        <div>
          <h1>Admin Dashboard</h1>
          <p>Monitor organizational innovation.</p>
        </div>

        <button
          className="primary-button"
          onClick={() =>
            navigate("/admin/pending-reviews")
          }
        >
          Review Ideas
        </button>

      </div>

      <StatusOverview ideas={ideas} role="Admin" />

      <section className="content-card">

        <div className="section-header">
          <h2>Pending Reviews</h2>
          <button
            className="secondary-button"
            onClick={() =>
              navigate("/admin/pending-reviews")
            }
          >
            View All
          </button>
        </div>

        <IdeaTable
          ideas={pendingIdeas}
          showUser={true}
        />

      </section>

    </div>
  );
}

export default AdminDashboard;
