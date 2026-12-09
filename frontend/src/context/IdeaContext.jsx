
import {
  createContext,
  useContext,
  useState,
  useEffect
} from "react";

import sampleIdeas from "../data/sampleIdeas";
import sampleUsers from "../data/sampleUsers";
import toast from "../components/toastService";
import {
  calculateOverallProgress,
  createProgressTracking,
  progressStages
} from "../data/progressStages";

const IdeaContext = createContext(null);

function normalizeIdea(idea) {

  const sample = sampleIdeas.find(
    (item) => item.id === idea.id
  );

  const normalized = {
    ...sample,
    ...idea
  };
  const savedTracking = Object.fromEntries(
    Object.entries(normalized.progressTracking ?? {}).filter(([key]) => key !== "lifecycleStatus")
  );

  return {
    ...normalized,
    effort: normalized.effort == null ? "" : String(normalized.effort).match(/\d+(?:\.\d+)?/)?.[0] ?? String(normalized.effort),
    timeline: normalized.timeline == null ? "" : String(normalized.timeline).match(/\d+(?:\.\d+)?/)?.[0] ?? String(normalized.timeline),

    status: ["Parked", "O"].includes(normalized.status)
      ? "On Hold"
      : normalized.status,

    progressTracking: {
      ...createProgressTracking(normalized.progress),
      ...savedTracking,
      stageProgress: {
        ...createProgressTracking(normalized.progress).stageProgress,
        ...(savedTracking.stageProgress ?? {})
      }
    },

    aiScores: normalized.aiScores ?? null,
    aiScoresAreMock: normalized.aiScoresAreMock ?? Boolean(normalized.aiScores),

    score: normalized.aiScores
      ? sample && !idea.aiScores
        ? sample.score
        : normalized.score
      : null,

    adminScores: normalized.adminScores ?? null,
    adminScore: normalized.adminScore ?? null,

    aiScoreAccepted: normalized.aiScoreAccepted ?? {},
    overrideReason: normalized.overrideReason ?? "",
    adminFeedback: normalized.adminFeedback ?? "",

    aiRecommendations:
      normalized.aiRecommendations ?? [],

    reviewHistory: normalized.reviewHistory ?? [],
    versionHistory: normalized.versionHistory ?? [],

    // Deletion information

    isDeleted: normalized.isDeleted ?? false,
    deletedBy: normalized.deletedBy ?? null,
    deletedAt: normalized.deletedAt ?? null
  };
}

export function IdeaProvider({ children }) {

  const [users, setUsers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("idealoop-users") || "[]");
      return [...sampleUsers, ...saved.filter((user) => !sampleUsers.some((sample) => sample.email === user.email))];
    } catch { return sampleUsers; }
  });
  const [projects, setProjects] = useState(() => {
    try { return JSON.parse(localStorage.getItem("idealoop-projects") || "null") || ["Core Platform", "Customer Experience", "Operations Modernization", "Security & Compliance", "Data & AI"]; }
    catch { return ["Core Platform", "Customer Experience", "Operations Modernization", "Security & Compliance", "Data & AI"]; }
  });

  const [allIdeas, setIdeas] = useState(() => {

    try {

      const saved = localStorage.getItem(
        "idealoop-ideas"
      );

      const records = saved
        ? JSON.parse(saved)
        : sampleIdeas;

      return records.map(normalizeIdea);

    } catch {

      return sampleIdeas.map(normalizeIdea);

    }

  });

  useEffect(() => {
    try {
      localStorage.setItem("idealoop-ideas", JSON.stringify(allIdeas));
    } catch (error) {
      console.error("Idea storage failed", error);
      toast.error("Changes could not be saved in this browser. Check available storage.");
    }

  }, [allIdeas]);

  useEffect(() => {
    try {
      localStorage.setItem("idealoop-users", JSON.stringify(users.filter((user) => !sampleUsers.some((sample) => sample.email === user.email))));
      localStorage.setItem("idealoop-projects", JSON.stringify(projects));
    } catch (error) { console.error("Organization settings could not be saved", error); }
  }, [users, projects]);

  // Display only active ideas

  const ideas = allIdeas.filter(
    (idea) => !idea.isDeleted
  );

  // Retain deleted ideas for audit purposes

  const deletedIdeas = allIdeas.filter(
    (idea) => idea.isDeleted
  );

  const addIdea = (idea) => {

    setIdeas((previous) => [
      ...previous,
      normalizeIdea(idea)
    ]);

  };

  const addUser = (user) => {
    if (sessionStorage.getItem("role") !== "Admin") return false;
    const normalizedEmail = user.email.trim().toLowerCase();
    if (users.some((entry) => entry.email.toLowerCase() === normalizedEmail)) return false;
    setUsers((previous) => [...previous, { ...user, email: normalizedEmail, id: `USER-${globalThis.crypto?.randomUUID?.()?.slice(0, 8) ?? Date.now()}`, role: "User" }]);
    return true;
  };

  const addProject = (name) => {
    if (sessionStorage.getItem("role") !== "Admin") return false;
    const clean = name.trim();
    if (!clean || projects.some((project) => project.toLowerCase() === clean.toLowerCase())) return false;
    setProjects((previous) => [...previous, clean]);
    return true;
  };

  const updateIdea = (id, updatedData) => {

    setIdeas((previous) =>
      previous.map((idea) =>
        idea.id === id && !idea.isDeleted
          ? { ...idea, ...updatedData }
          : idea
      )
    );

  };

  const getIdeaById = (id) => {

    return ideas.find(
      (idea) => idea.id === id
    );

  };

  // Drafts can be edited or deleted by their owner or an admin.
  const canEditIdea = (idea) => {
    if (!idea || idea.isDeleted || idea.status !== "Draft") {
      return false;
    }

    const role = sessionStorage.getItem("role");
    const email = sessionStorage.getItem("email");

    return role === "Admin" || (role === "User" && Boolean(email) && idea.email === email);
  };

  const canDeleteIdea = (idea) => {
    return canEditIdea(idea);
  };

  const updateDraftIdea = (id, updatedData) => {
    const idea = allIdeas.find((item) => item.id === id);
    if (!canEditIdea(idea)) return false;

    setIdeas((previous) => previous.map((item) =>
      item.id === id && canEditIdea(item)
        ? { ...item, ...updatedData }
        : item
    ));
    return true;
  };

  const updateIdeaProgress = (id, progressTracking) => {
    const idea = allIdeas.find((item) => item.id === id && !item.isDeleted);
    const role = sessionStorage.getItem("role");
    const email = sessionStorage.getItem("email");

    if (
      !idea ||
      idea.status !== "Approved" ||
      role !== "User" ||
      !email ||
      idea.email !== email ||
      !progressStages.includes(progressTracking?.currentStage)
    ) {
      return false;
    }

    const stageValues = progressTracking.stageProgress;
    const valid = progressStages.every((stage) => {
      const value = Number(stageValues?.[stage]);
      return Number.isFinite(value) && value >= 0 && value <= 100;
    });
    if (!valid) return false;

    const normalizedTracking = {
      currentStage: progressTracking.currentStage,
      stageProgress: Object.fromEntries(
        progressStages.map((stage) => [stage, Number(stageValues[stage])])
      )
    };

    setIdeas((previous) => previous.map((item) =>
      item.id === id && item.status === "Approved" && item.email === email
        ? {
            ...item,
            progressTracking: normalizedTracking,
            progress: calculateOverallProgress(normalizedTracking.stageProgress)
          }
        : item
    ));
    return true;
  };

  // Soft delete an idea

  const deleteIdea = (id) => {

    const idea = allIdeas.find(
      (item) => item.id === id
    );

    if (!canDeleteIdea(idea)) {
      return false;
    }

    setIdeas((previous) =>
      previous.map((item) =>
        item.id === id
          ? {
              ...item,
              isDeleted: true,
              deletedBy:
                sessionStorage.getItem("email"),
              deletedAt:
                new Date().toISOString()
            }
          : item
      )
    );

    return true;
  };

  return (
    <IdeaContext.Provider
      value={{
        ideas,
        users,
        projects,
        deletedIdeas,
        addIdea,
        addUser,
        addProject,
        updateIdea,
        updateDraftIdea,
        updateIdeaProgress,
        getIdeaById,
        deleteIdea,
        canDeleteIdea,
        canEditIdea
      }}
    >
      {children}
    </IdeaContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIdeas() {

  return useContext(IdeaContext);

}
