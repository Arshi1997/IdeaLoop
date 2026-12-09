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
import sampleUsers from "../data/sampleUsers";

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
    progress: idea.progress ?? 0,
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
    progress: 0,
    isDraft: true,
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

  useEffect(() => {
    try {
      localStorage.setItem("idealoop-users", JSON.stringify(users.filter((user) => !sampleUsers.some((sample) => sample.email === user.email))));
      localStorage.setItem("idealoop-projects", JSON.stringify(projects));
    } catch (err) {
      console.error("Organization settings could not be saved", err);
    }
  }, [users, projects]);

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

  const standaloneIdeas = backendIdeas.filter((idea) => !idea.id.startsWith("COLLAB-"));
  const ideas = [...standaloneIdeas, ...drafts.map(normalizeDraft)];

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

  const addUser = useCallback((user) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    const normalizedEmail = user.email.trim().toLowerCase();
    if (users.some((entry) => entry.email.toLowerCase() === normalizedEmail)) return false;
    setUsers((prev) => [...prev, { ...user, email: normalizedEmail, id: `USER-${crypto.randomUUID().slice(0, 8)}`, role: "User" }]);
    return true;
  }, [users]);

  const addProject = useCallback((name) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    const clean = name.trim();
    if (!clean || projects.some((project) => project.toLowerCase() === clean.toLowerCase())) return false;
    setProjects((prev) => [...prev, clean]);
    return true;
  }, [projects]);

  const updateUser = useCallback((email, updates) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    setUsers((prev) => prev.map((user) => user.email === email ? { ...user, ...updates } : user));
    return true;
  }, []);

  const deleteUser = useCallback((email) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    setUsers((prev) => prev.filter((user) => user.email !== email));
    return true;
  }, []);

  const updateProject = useCallback((oldName, newName) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    const clean = newName.trim();
    if (!clean || projects.some((project) => project !== oldName && project.toLowerCase() === clean.toLowerCase())) return false;
    setProjects((prev) => prev.map((project) => project === oldName ? clean : project));
    return true;
  }, [projects]);

  const deleteProject = useCallback((name) => {
    if (getSessionActor().uiRole !== "Admin") return false;
    setProjects((prev) => prev.filter((project) => project !== name));
    return true;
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
        users,
        projects,
        backendIdeas: standaloneIdeas,
        collaborationIdeas: backendIdeas.filter((idea) => idea.id.startsWith("COLLAB-")),
        drafts,
        loading,
        error,
        refreshIdeas,
        getIdeaById,
        saveDraft,
        removeDraft,
        addUser,
        addProject,
        updateUser,
        deleteUser,
        updateProject,
        deleteProject,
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
