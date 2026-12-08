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

    status: normalized.status === "On Hold"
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
    versionHistory: normalized.versionHistory ?? []
  };
}

export function IdeaProvider({ children }) {

  const [ideas, setIdeas] = useState(() => {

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
      JSON.stringify(ideas)
    );

  }, [ideas]);

  const addIdea = (idea) => {

    setIdeas((previous) => [
      ...previous,
      normalizeIdea(idea)
    ]);

  };

  const updateIdea = (id, updatedData) => {

    setIdeas((previous) =>
      previous.map((idea) =>
        idea.id === id
          ? { ...idea, ...updatedData }
          : idea
      )
    );

  };

  const getIdeaById = (id) => {
    return ideas.find((idea) => idea.id === id);
  };

  return (
    <IdeaContext.Provider
      value={{
        ideas,
        addIdea,
        updateIdea,
        getIdeaById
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