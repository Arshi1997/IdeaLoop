
import {
  createContext,
  useContext,
  useState,
  useEffect
} from "react";

import sampleIdeas from "../data/sampleIdeas";

const IdeaContext = createContext(null);

function normalizeIdea(idea) {

  const sample = sampleIdeas.find(
    (item) => item.id === idea.id
  );

  const normalized = {
    ...sample,
    ...idea
  };

  return {
    ...normalized,

    status: normalized.status === "Parked"
      ? "On Hold"
      : normalized.status,

    aiScores: normalized.aiScores ?? null,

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

    localStorage.setItem(
      "idealoop-ideas",
      JSON.stringify(allIdeas)
    );

  }, [allIdeas]);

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

  // Check delete permissions

  const canDeleteIdea = (idea) => {

    if (!idea || idea.isDeleted) {
      return false;
    }

    const role = sessionStorage.getItem("role");
    const email = sessionStorage.getItem("email");

    if (!email) {
      return false;
    }

    if (role === "Admin") {
      return idea.status !== "Draft";
    }

    if (role === "User") {

      const allowedStatuses = [
        "Draft",
        "Under Review",
        "Needs Revision"
      ];

      return (
        idea.email === email &&
        allowedStatuses.includes(idea.status)
      );

    }

    return false;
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
        deletedIdeas,
        addIdea,
        updateIdea,
        getIdeaById,
        deleteIdea,
        canDeleteIdea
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
