import { Bot, MessageCircle, Plus, RefreshCw, Sparkles, Trophy } from "lucide-react";

import { useNavigate } from "react-router-dom";
import IdeaTable from "../../components/IdeaTable";
import StatusOverview from "../../components/StatusOverview";
import { useIdeas } from "../../context/IdeaContext";
import { isUserIdea } from "../../api/idealoopApi";

function UserDashboard() {

  const navigate = useNavigate();
  const { ideas, loading, error, refreshIdeas } = useIdeas();

  const email = sessionStorage.getItem("email");

  const myIdeas = ideas.filter((idea) => isUserIdea(idea, email));
  const orgIdeas = ideas.filter((idea) => !idea.isDraft && !isUserIdea(idea, email));
  const userName = sessionStorage.getItem("name") || "innovator";

  return (
    <div>

      <div className="page-header">

        <div>
          <h1>User Dashboard</h1>
          <p>Manage and track your innovations.</p>
        </div>

        <div className="table-actions">
          <button className="secondary-button" onClick={refreshIdeas} disabled={loading}><RefreshCw size={16} /> Refresh</button>
          <button className="primary-button" onClick={() => navigate("/user/new-idea")}><Plus size={18} /> New Idea</button>
        </div>

      </div>

      {error && <div className="error-message" role="alert">{error}</div>}

      <section className="dashboard-assistant">
        <div className="assistant-orb"><Bot size={27} /></div>
        <div className="assistant-copy">
          <span className="assistant-kicker"><Sparkles size={14} /> YOUR IDEA COMPANION</span>
          <h2>Hey, {userName}! What are we dreaming up today?</h2>
          <p>Share a fresh thought or revisit an idea together. I’ll help you get it ready for review.</p>
          <div className="assistant-actions">
            <button className="primary-button" onClick={() => navigate("/user/new-idea")}><Plus size={17} /> Start a new idea</button>
            <button className="assistant-quiet-button" onClick={() => navigate("/user/chatbot")}><MessageCircle size={16} /> Open AI chat</button>
          </div>
        </div>
        <span className="assistant-sparkle sparkle-one">✦</span>
        <span className="assistant-sparkle sparkle-two">✧</span>
      </section>

      <StatusOverview ideas={myIdeas} role="User" />

      <button className="dashboard-leaderboard-link" onClick={() => navigate("/user/leaderboard")}>
        <span><Trophy size={18} /> See what your community is creating</span><span>Explore leaderboard →</span>
      </button>

      <section className="content-card">

        <div className="section-header">
          <h2>Recent Ideas</h2>

          <button
            className="secondary-button"
            onClick={() => navigate("/user/my-ideas")}
          >
            View All
          </button>
        </div>

        <IdeaTable
          ideas={[...myIdeas].reverse().slice(0, 5)}
        />

      </section>

      <section className="content-card">
        <div className="section-header"><h2>Recent Organization Ideas ({orgIdeas.length})</h2><button className="secondary-button" onClick={() => navigate("/user/leaderboard")}>Explore the leaderboard</button></div>
        <IdeaTable ideas={[...orgIdeas].reverse().slice(0, 5)} showUser />
      </section>

    </div>
  );
}

export default UserDashboard;
