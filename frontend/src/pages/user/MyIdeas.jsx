import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Plus, Search } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import {
  formatApiError,
  getSessionActor,
  isUserIdea,
  saveImplementationProgress,
} from "../../api/idealoopApi";
import toast from "../../components/toastService";

const progressStages = ["Design", "Development", "Testing", "Maintenance", "Live"];
const progressStatuses = new Set(["Approved", "In Progress", "Delivered"]);

function MyIdeas({ title = "My Ideas", fixedStatus = "All" }) {
  const { ideas, error, refreshIdeas } = useIdeas();
  const navigate = useNavigate();
  const { actor, email } = getSessionActor();

  useEffect(() => {
    const timer = setTimeout(() => void refreshIdeas(), 0);
    return () => clearTimeout(timer);
  }, [refreshIdeas]);

  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "All";
  const [sort, setSort] = useState("default");
  const [scope, setScope] = useState("mine");
  const [progressDrafts, setProgressDrafts] = useState({});
  const [savingProgress, setSavingProgress] = useState(null);
  const [visibleCount, setVisibleCount] = useState(0);

  const fixedStatuses = Array.isArray(fixedStatus)
    ? fixedStatus
    : fixedStatus === "All"
    ? null
    : [fixedStatus];

  const filteredIdeas = ideas
    .filter((idea) => {
      if (scope === "mine" && !isUserIdea(idea, email)) {
        return false;
      }
      if (scope === "all" && idea.isDraft) {
        return false;
      }

      const matchesSearch = `${idea.id} ${idea.title} ${idea.department || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesStatus = fixedStatuses
        ? fixedStatuses.includes(idea.status)
        : status === "All" || idea.status === status;

      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sort === "highest") {
        return (b.effectiveScore ?? b.score ?? -1) - (a.effectiveScore ?? a.score ?? -1);
      }
      if (sort === "lowest") {
        return (a.effectiveScore ?? a.score ?? 99) - (b.effectiveScore ?? b.score ?? 99);
      }
      if (sort === "title") {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

  const canUpdateProgress = (idea) => {
    if (!progressStatuses.has(idea.status) || actor === "anonymous") return false;
    const editableUsers = [
      idea.owner || idea.submitter,
      ...(String(idea.id).startsWith("COLLAB-") ? idea.contributors || [] : []),
    ];
    return editableUsers.some(
      (person) => String(person || "").trim().toLowerCase() === actor.trim().toLowerCase(),
    );
  };

  const saveProgress = async (idea) => {
    const stage = progressDrafts[idea.id];
    if (!stage || savingProgress) return;

    setSavingProgress(idea.id);
    try {
      await saveImplementationProgress(idea.id, {
        actor,
        stage,
      });
      await refreshIdeas();
      setProgressDrafts((previous) => {
        const next = { ...previous };
        delete next[idea.id];
        return next;
      });
      toast.success(`Progress updated for ${idea.title}.`);
    } catch (saveError) {
      toast.error(formatApiError(saveError, "Could not update idea progress."));
    } finally {
      setSavingProgress(null);
    }
  };

  const renderProgress = (idea) => {
    if (!canUpdateProgress(idea)) {
      return <span>{idea.progress_stage || "Stage not set"}</span>;
    }

    const currentStage = progressStages.includes(idea.progress_stage)
      ? idea.progress_stage
      : "";
    const selectedStage = progressDrafts[idea.id] ?? currentStage;

    return (
      <div
        className="my-ideas-progress"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <select
          className="my-ideas-stage-select"
          aria-label={`Progress stage for ${idea.title}`}
          value={selectedStage}
          disabled={savingProgress !== null}
          onChange={(event) => setProgressDrafts((previous) => ({
            ...previous,
            [idea.id]: event.target.value,
          }))}
        >
          <option value="" disabled>Select stage</option>
          {progressStages.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
        </select>
        {progressDrafts[idea.id] && progressDrafts[idea.id] !== currentStage && (
          <button
            type="button"
            className="stage-save-button"
            disabled={savingProgress !== null}
            onClick={() => void saveProgress(idea)}
          >
            {savingProgress === idea.id ? "Saving..." : <><Check size={14} /> Save</>}
          </button>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p>View, track, and revise submitted ideas or explore organization proposals.</p>
        </div>

        <button className="primary-button" onClick={() => navigate("/user/new-idea")}>
          <Plus size={18} />
          New Idea
        </button>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <section className="content-card">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Search ideas"
              placeholder="Search ideas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            aria-label="Scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="mine">My Ideas</option>
            <option value="all">All Org Ideas</option>
          </select>

          {!fixedStatuses && (
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setParams(e.target.value === "All" ? {} : { status: e.target.value })}
            >
              <option value="All">All Status</option>
              <option value="Submitted">Submitted</option>
              <option value="Re-submitted">Re-submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="Needs Revision">Needs Revision</option>
              <option value="Approved">Approved</option>
              <option value="In Progress">In Progress</option>
              <option value="Delivered">Delivered</option>
              <option value="Rejected">Rejected</option>
              <option value="Merged">Merged</option>
              <option value="Collabed">Collabed</option>
              <option value="Draft">Draft</option>
            </select>
          )}

          <select
            aria-label="Sort ideas"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="default">Sort By</option>
            <option value="highest">Highest Score</option>
            <option value="lowest">Lowest Score</option>
            <option value="title">Title A-Z</option>
          </select>
        </div>

        <IdeaTable
          ideas={filteredIdeas}
          showUser={scope === "all"}
          renderProgress={renderProgress}
          onVisibleCountChange={setVisibleCount}
        />

        <p className="table-count">
          Showing {visibleCount} {visibleCount === 1 ? "idea" : "ideas"}
        </p>
      </section>
    </div>
  );
}

export default MyIdeas;
