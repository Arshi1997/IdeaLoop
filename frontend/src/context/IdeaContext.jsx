import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";

import {
  deleteIdeaApi,
  fetchIdeas,
  formatApiError,
  getSessionActor,
} from "../api/idealoopApi";

const IdeaContext = createContext(null);
const DRAFTS_STORAGE_KEY = "idealoop-drafts";
const DRAFT_SEQUENCE_KEY = "idealoop-draft-sequence";

function lastDraftNumber(drafts, userId) {
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(`${DRAFT_SEQUENCE_KEY}:${userId}`));
  } catch {
    // Fall back to the drafts already loaded in memory.
  }
  const prefix = `${userId}_DRAFT-`;
  return drafts.reduce((max, draft) => {
    const suffix = draft.id?.startsWith(prefix) ? draft.id.slice(prefix.length) : "";
    return /^\d+$/.test(suffix) ? Math.max(max, Number(suffix)) : max;
  }, Number.isSafeInteger(saved) && saved > 0 ? saved : 0);
}

function draftReference(userId, number) {
  return `${userId}_DRAFT-${String(number).padStart(3, "0")}`;
}

function migrateDrafts(drafts, userId, email) {
  let sequence = lastDraftNumber(drafts, userId);
  return drafts.map((draft) => {
    if (!draft.id?.startsWith("DRAFT-") || draft.email?.trim().toLowerCase() !== email) return draft;
    return { ...draft, previousId: draft.id, id: draftReference(userId, ++sequence) };
  });
}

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
  const description = idea.description || "";
  const readMeta = (label) => description.match(new RegExp(`(?:^|\\|)\\s*${label}:\\s*([^|\\n]+)`, "i"))?.[1]?.trim() || "";
  return {
    ...idea,
    category: idea.category || readMeta("Category"),
    version: idea.current_version ?? 1,
    submittedBy: idea.submitter || "anonymous",
    email: idea.submitter || "",
    score: idea.ai_overall ?? null,
    adminScore: idea.has_override ? idea.overall : null,
    effectiveScore: idea.overall ?? null,
    scoreScale: 5,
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
    isDraft: true,
  };
}

export function IdeaProvider({ children }) {
  const [backendIdeas, setBackendIdeas] = useState([]);
  const [drafts, setDrafts] = useState(loadDrafts);
  const draftSequence = useRef(new Map());
  // Session storage changes at sign-in and sign-out, alongside route navigation.
  useLocation();
  const userId = sessionStorage.getItem("userId");
  const email = getSessionActor().email.trim().toLowerCase();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
      if (userId) localStorage.setItem(`${DRAFT_SEQUENCE_KEY}:${userId}`, String(lastDraftNumber(drafts, userId)));
    } catch {
      // Ignore storage quota errors
    }
  }, [drafts, userId]);

  useEffect(() => {
    if (!userId || !email) return;
    const timer = window.setTimeout(() => setDrafts((previous) => migrateDrafts(previous, userId, email)), 0);
    return () => window.clearTimeout(timer);
  }, [email, userId]);

  const refreshIdeas = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchIdeas();
      setBackendIdeas(Array.isArray(data) ? data.map(normalizeBackendIdea) : []);
    } catch (err) {
      setError(formatApiError(err, "Unable to reach IdeaPool backend."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshIdeas(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshIdeas]);

  const standaloneIdeas = useMemo(
    () => backendIdeas.filter((idea) => !idea.id.startsWith("COLLAB-")),
    [backendIdeas],
  );
  const collaborationIdeas = useMemo(
    () => backendIdeas.filter((idea) => idea.id.startsWith("COLLAB-")),
    [backendIdeas],
  );
  const ideas = useMemo(
    () => [...standaloneIdeas, ...drafts.map(normalizeDraft)],
    [drafts, standaloneIdeas],
  );

  const getIdeaById = useCallback(
    (id) => ideas.find((idea) => idea.id === id),
    [ideas]
  );

  const saveDraft = useCallback((draftData) => {
    let id = draftData.id;
    if (!id) {
      const ownerId = userId || email;
      const sequence = Math.max(draftSequence.current.get(ownerId) || 0, lastDraftNumber(drafts, ownerId)) + 1;
      draftSequence.current.set(ownerId, sequence);
      id = draftReference(ownerId, sequence);
      try {
        localStorage.setItem(`${DRAFT_SEQUENCE_KEY}:${ownerId}`, String(sequence));
      } catch {
        // Keep the sequence in memory if storage is full.
      }
    }
    const record = normalizeDraft({
      ...draftData,
      id,
      updatedAt: new Date().toISOString(),
    });
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === id);
      return exists ? prev.map((d) => (d.id === id ? { ...d, ...record } : d)) : [record, ...prev];
    });
    return record;
  }, [drafts, email, userId]);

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
    if (!idea.isDraft && idea.status !== "Draft") return false;
    return uiRole === "Admin" || (idea.email || "").toLowerCase() === email.toLowerCase();
  }, []);

  const canEditIdea = useCallback((idea) => {
    if (!idea || (!idea.isDraft && idea.status !== "Draft")) return false;
    const { email, uiRole } = getSessionActor();
    return uiRole === "Admin" || Boolean(email && (idea.email || "").toLowerCase() === email.toLowerCase());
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
        backendIdeas: standaloneIdeas,
        collaborationIdeas,
        drafts,
        loading,
        error,
        refreshIdeas,
        getIdeaById,
        saveDraft,
        removeDraft,
        deleteIdea,
        canDeleteIdea,
        canEditIdea,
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
