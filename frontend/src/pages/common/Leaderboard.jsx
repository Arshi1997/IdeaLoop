import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Award, Crown, Medal, Trophy } from "lucide-react";
import { useIdeas } from "../../context/IdeaContext";
import sampleIdeas from "../../data/sampleIdeas";
import "./Leaderboard.css";

const medalIcons = [Crown, Medal, Award];

export default function Leaderboard({ role }) {
  const { ideas } = useIdeas();
  const [mode, setMode] = useState("Overall");
  const base = role === "Admin" ? "/admin/ideas" : "/user/ideas";
  const viewerEmail = sessionStorage.getItem("email");
  const { ranked, showingSamples } = useMemo(() => {
    const submitted = ideas.filter((idea) => idea.status !== "Draft");
    const samples = submitted.length === 0;
    const source = samples ? sampleIdeas.map((idea, index) => ({
      ...idea,
      category: ["Automation", "Automation", "Process Improvement", "Artificial Intelligence", "Cost Optimization", "Cost Optimization", "Security", "Artificial Intelligence"][index],
      projects: [["Operations Modernization"], ["Operations Modernization"], ["Core Platform"], ["Data & AI"], ["Customer Experience"], ["Workplace Experience"], ["Security & Compliance"], ["Data & AI"]][index],
      isLeaderboardSample: true
    })) : submitted;
    return {
      showingSamples: samples,
      ranked: source.map((idea) => ({ ...idea, rankingScore: Number(idea.adminScore ?? idea.score) }))
        .sort((a, b) => (Number.isFinite(b.rankingScore) ? b.rankingScore : -1) - (Number.isFinite(a.rankingScore) ? a.rankingScore : -1) || a.title.localeCompare(b.title))
    };
  }, [ideas]);

  const grouped = mode === "Overall" ? [["Overall leadership", ranked]] : Object.entries(
    ranked.reduce((groups, idea) => {
      const group = idea[mode.toLowerCase()] || `Unassigned ${mode.toLowerCase()}`;
      (groups[group] ??= []).push(idea);
      return groups;
    }, {})
  ).sort(([a], [b]) => a.localeCompare(b));

  return (
    <main className="leaderboard-page">
      <header className="leaderboard-hero">
        <div className="leaderboard-hero-icon"><Trophy size={25} /></div>
        <p className="leaderboard-eyebrow">IDEALOOP · CELEBRATING BRIGHT IDEAS</p>
        <h1>Innovation leaderboard</h1>
        <p>See the ideas making a difference across your organization.</p>
        <div className="leaderboard-total"><strong>{ranked.length}</strong><span>submitted ideas ranked</span></div>
        {showingSamples && <span className="leaderboard-sample-badge">SAMPLE IDEAS</span>}
      </header>

      <div className="leaderboard-toolbar" role="tablist" aria-label="Leaderboard view">
        {["Overall", "Department", "Category"].map((item) => (
          <button key={item} type="button" role="tab" aria-selected={mode === item} className={mode === item ? "selected" : ""} onClick={() => setMode(item)}>
            {item === "Overall" ? <Trophy size={16} /> : item === "Department" ? <Medal size={16} /> : <Award size={16} />}{item}
          </button>
        ))}
        <span className="leaderboard-score-note">{showingSamples ? "Sample AI scores" : ranked.some((idea) => idea.adminScore != null) ? "Admin-adjusted scores first" : "AI evaluation scores"} · out of {ranked[0]?.scoreScale ?? 100}</span>
      </div>

      {ranked.length === 0 ? <section className="leaderboard-empty">Ideas will appear here after they are submitted for review.</section> : (
        <div className="leaderboard-groups">
          {grouped.map(([groupName, entries]) => (
            <section className="leaderboard-group" key={groupName}>
              {mode !== "Overall" && <h2>{groupName}<span>{entries.length} {entries.length === 1 ? "idea" : "ideas"}</span></h2>}
              <div className="leaderboard-list">
                {entries.map((idea, index) => {
                  const Icon = medalIcons[index] ?? Trophy;
                  const score = Number.isFinite(idea.rankingScore) ? idea.rankingScore : null;
                  const className = `leaderboard-row ${index < 3 ? `rank-${index + 1}` : ""}`;
                  const details = <><span className="leaderboard-rank"><Icon size={index < 3 ? 19 : 15} /><b>#{index + 1}</b></span><span className="leaderboard-idea"><strong>{idea.title}</strong><small>{idea.department || "Team not set"} · {idea.category || "Category not set"} · {(idea.projects ?? []).join(", ") || "No linked project"} · {idea.submittedBy || idea.email}</small></span><span className="leaderboard-status">{idea.status}</span><span className="leaderboard-score"><b>{score == null ? "—" : score.toFixed(score % 1 ? 1 : 0)}</b><small>/ {idea.scoreScale ?? 100}</small></span></>;
                  const canOpen = !showingSamples && (role === "Admin" || idea.email === viewerEmail || (idea.contributors ?? []).includes(viewerEmail));
                  return canOpen
                    ? <Link className={className} key={idea.id} to={`${base}/${idea.id}`}>{details}</Link>
                    : <div className={className} key={idea.id}>{details}</div>;
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
