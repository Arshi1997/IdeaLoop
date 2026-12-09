import { Bot, MessageCircle, Plus, Sparkles, Trophy } from "lucide-react";

import { useNavigate } from "react-router-dom";
import IdeaTable from "../../components/IdeaTable";
import StatusOverview from "../../components/StatusOverview";
import { useIdeas } from "../../context/IdeaContext";
import { useState } from "react";
import AIAnalysisModal from "../../components/AIAnalysisModal";

function UserDashboard() {

  const navigate = useNavigate();
  const { ideas } = useIdeas();

  const email = sessionStorage.getItem("email");

  const myIdeas = ideas.filter(
    (idea) => idea.email === email
  );
  const [assistantIdea, setAssistantIdea] = useState(null);
  const latestIdea = [...myIdeas].filter((idea) => idea.status !== "Draft").reverse()[0];
  const userName = sessionStorage.getItem("name") || "innovator";

  return (
    <div>

      <div className="page-header">

        <div>
          <h1>User Dashboard</h1>
          <p>Manage and track your innovations.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate("/user/new-idea")}
        >
          <Plus size={18} />
          New Idea
        </button>

      </div>

      <section className="dashboard-assistant">
        <div className="assistant-orb"><Bot size={27} /></div>
        <div className="assistant-copy">
          <span className="assistant-kicker"><Sparkles size={14} /> YOUR IDEA COMPANION</span>
          <h2>Hey, {userName}! What are we dreaming up today?</h2>
          <p>Share a fresh thought or revisit an idea together. I’ll help you get it ready for review.</p>
          <div className="assistant-actions">
            <button className="primary-button" onClick={() => navigate("/user/new-idea")}><Plus size={17} /> Start a new idea</button>
            {latestIdea && <button className="assistant-quiet-button" onClick={() => setAssistantIdea(latestIdea)}><MessageCircle size={16} /> Revisit your latest idea</button>}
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

      {assistantIdea && <AIAnalysisModal idea={assistantIdea} userName={userName} onClose={() => setAssistantIdea(null)} />}

    </div>
  );
}

export default UserDashboard;
