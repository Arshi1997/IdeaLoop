import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  deleteIdeaApi,
  fetchIdeas,
  formatApiError,
  getSessionActor,
} from "../api/idealoopApi";

const IdeaContext = createContext(null);
const DRAFTS_STORAGE_KEY = "idealoop-drafts";

function loadDrafts() {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeBackendIdea(idea) {
  return {
    ...idea,
    version: idea.current_version ?? 1,
    submittedBy: idea.submitter || "anonymous",
    email: idea.submitter || "",
    score: idea.ai_overall ?? null,
    adminScore: idea.has_override ? idea.overall : null,
    effectiveScore: idea.overall ?? null,
    progress: idea.progress ?? 0,
    isDraft: false,
  };
}

function normalizeDraft(draft) {
  return {
    ...draft,
    version: 1,
    current_version: 1,
    status: "Draft",
    submittedBy: draft.submittedBy || draft.email || "anonymous",
    score: null,
    adminScore: null,
    effectiveScore: null,
    progress: 0,
    isDraft: true,
  };
}

export function IdeaProvider({ children }) {
  const [backendIdeas, setBackendIdeas] = useState([]);
  const [drafts, setDrafts] = useState(loadDrafts);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // Ignore storage quota errors
    }
  }, [drafts]);

  const refreshIdeas = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchIdeas();
      setBackendIdeas(Array.isArray(data) ? data.map(normalizeBackendIdea) : []);
    } catch (err) {
      setError(formatApiError(err, "Unable to reach IdeaLoop backend."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshIdeas();
  }, [refreshIdeas]);

  const ideas = [...backendIdeas, ...drafts.map(normalizeDraft)];

  const getIdeaById = useCallback(
    (id) => ideas.find((idea) => idea.id === id),
    [ideas]
  );

  const saveDraft = useCallback((draftData) => {
    const id = draftData.id || `DRAFT-${crypto.randomUUID().slice(0, 8)}`;
    const record = normalizeDraft({
      ...draftData,
      id,
      updatedAt: new Date().toISOString(),
    });
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === id);
      return exists ? prev.map((d) => (d.id === id ? record : d)) : [record, ...prev];
    });
    return record;
  }, []);

  const removeDraft = useCallback((draftId) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
  }, []);

  const canDeleteIdea = useCallback((idea) => {
    if (!idea) {
      return false;
    }
    const { email, uiRole } = getSessionActor();
    if (!email) {
      return false;
    }
    if (idea.isDraft || idea.status === "Draft") {
      return (idea.email || "").toLowerCase() === email.toLowerCase();
    }
    if (uiRole === "Admin") {
      return true;
    }
    const isOwner =
      (idea.submitter || "").toLowerCase() === email.toLowerCase() ||
      (idea.contributors || []).some((c) => c.toLowerCase() === email.toLowerCase());
    return isOwner && ["Submitted", "Needs Revision"].includes(idea.status);
  }, []);

  const deleteIdea = useCallback(
    async (id) => {
      const target = ideas.find((item) => item.id === id);
      if (!canDeleteIdea(target)) {
        return false;
      }
      if (target.isDraft || target.status === "Draft") {
        removeDraft(id);
        return true;
      }
      const { actor, backendRole } = getSessionActor();
      await deleteIdeaApi(id, actor, backendRole);
      await refreshIdeas();
      return true;
    },
    [ideas, canDeleteIdea, removeDraft, refreshIdeas]
  );

  return (
    <IdeaContext.Provider
      value={{
        ideas,
        backendIdeas,
        drafts,
        loading,
        error,
        refreshIdeas,
        getIdeaById,
        saveDraft,
        removeDraft,
        deleteIdea,
        canDeleteIdea,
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
