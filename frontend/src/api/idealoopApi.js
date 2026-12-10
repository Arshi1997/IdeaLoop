import axios from "axios";

const BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export const api = axios.create({
  baseURL: `${BASE_URL}/api/idealoop`,
  headers: {
    "Content-Type": "application/json",
  },
});

let pendingRequests = 0;
const requestListeners = new Set();
const sendRequest = axios.getAdapter(api.defaults.adapter);

export function subscribeToRequests(listener) {
  requestListeners.add(listener);
  return () => requestListeners.delete(listener);
}

export function getPendingRequestCount() {
  return pendingRequests;
}

function changePendingCount(change) {
  pendingRequests += change;
  requestListeners.forEach((listener) => listener());
}

api.defaults.adapter = async (config) => {
  if (config.url === "/similar") return sendRequest(config);
  changePendingCount(1);
  try {
    return await sendRequest(config);
  } finally {
    changePendingCount(-1);
  }
};

export function getSessionActor() {
  const email = sessionStorage.getItem("email") || "";
  const name = sessionStorage.getItem("name") || "";
  const uiRole = sessionStorage.getItem("role") || "User";
  const backendRole = uiRole === "Admin" ? "committee" : "employee";
  return {
    actor: email || name || "anonymous",
    email,
    name,
    uiRole,
    backendRole,
  };
}

export function formatApiError(err, fallback = "Request failed.") {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item?.msg || JSON.stringify(item)).join("; ");
  }
  return err?.message || fallback;
}

export function clearSession() {
  ["userId", "name", "email", "role", "department", "idealoop-similar-draft"].forEach((key) => {
    sessionStorage.removeItem(key);
  });
}

export async function validateAccountSession(signal) {
  const { email, backendRole } = getSessionActor();
  const { data } = await api.get("/auth/session", {
    params: { user_id: sessionStorage.getItem("userId"), email, role: backendRole },
    signal,
  });
  return data;
}

export async function authenticateUser(email, password) {
  const { data } = await api.post("/auth/login", { email, password });
  return data;
}

function adminRequestContext() {
  const { actor, backendRole } = getSessionActor();
  return { actor, role: backendRole };
}

function adminRequestBody(body) {
  return { ...body, ...adminRequestContext() };
}

export async function fetchOrganizationUsers() {
  const { data } = await api.get("/admin/users", { params: adminRequestContext() });
  return data;
}

export async function createOrganizationUser(user) {
  const { data } = await api.post("/admin/users", adminRequestBody(user));
  return data;
}

export async function updateOrganizationUser(userId, updates) {
  const { data } = await api.put(`/admin/users/${encodeURIComponent(userId)}`, adminRequestBody(updates));
  return data;
}

export async function deleteOrganizationUser(userId) {
  const { data } = await api.delete(`/admin/users/${encodeURIComponent(userId)}`, { params: adminRequestContext() });
  return data;
}

export async function fetchOrganizationProjects() {
  const { data } = await api.get("/admin/projects", { params: adminRequestContext() });
  return data;
}

export async function fetchIdeaUsage(signal) {
  const { data } = await api.get("/admin/idea-usage", { params: adminRequestContext(), signal });
  return data;
}

export async function updateIdeaUsage(ideaId, usage) {
  const { data } = await api.put(`/admin/idea-usage/${encodeURIComponent(ideaId)}`, adminRequestBody(usage));
  return data;
}

export async function addIdeasToProject(projectId, ideaIds) {
  const { data } = await api.post(`/admin/projects/${encodeURIComponent(projectId)}/ideas`,
    adminRequestBody({ idea_ids: ideaIds }));
  return data;
}

export async function createOrganizationProject(name) {
  const { data } = await api.post("/admin/projects", adminRequestBody({ name }));
  return data;
}

export async function updateOrganizationProject(projectId, name) {
  const { data } = await api.put(`/admin/projects/${encodeURIComponent(projectId)}`, adminRequestBody({ name }));
  return data;
}

export async function deleteOrganizationProject(projectId) {
  const { data } = await api.delete(`/admin/projects/${encodeURIComponent(projectId)}`, { params: adminRequestContext() });
  return data;
}

export function isUserIdea(idea, email) {
  if (!idea || !email) {
    return false;
  }
  const normalizedEmail = email.toLowerCase();
  if ((idea.submitter || "").toLowerCase() === normalizedEmail) {
    return true;
  }
  if ((idea.email || "").toLowerCase() === normalizedEmail) {
    return true;
  }
  return (idea.contributors || []).some(
    (c) => String(c).toLowerCase() === normalizedEmail
  );
}

export async function fetchIdeas(status = "", signal) {
  const { data } = await api.get("/ideas", {
    params: status ? { status } : {},
    signal,
  });
  return data;
}

export async function fetchIdeaDetail(ideaId) {
  const { data } = await api.get(`/ideas/${encodeURIComponent(ideaId)}`);
  return data;
}

export async function checkSimilarWhileTyping(text, submitter) {
  const { data } = await api.get("/similar", { params: { text, submitter } });
  return data;
}

export async function suggestIdeaFields(fields) {
  const { data } = await api.post("/idea-form/suggestions", { fields });
  return data;
}

export async function submitIdea(payload) {
  const { data } = await api.post("/ideas", payload);
  return data;
}

export async function analyseIdea(ideaId) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/analyse`);
  return data;
}

export async function checkOverlaps(ideaId) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/overlaps`);
  return data;
}

export async function refineIdea(ideaId, payload) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/refine`, payload);
  return data;
}

export async function improveIdea(ideaId, actor, role) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/improve`, { actor, role });
  return data;
}

export async function acceptVersion(ideaId, version, actor, role) {
  const { data } = await api.post(
    `/ideas/${encodeURIComponent(ideaId)}/versions/${version}/accept`,
    { actor, role }
  );
  return data;
}

export async function rejectVersion(ideaId, version, actor, role, reason = "") {
  const { data } = await api.post(
    `/ideas/${encodeURIComponent(ideaId)}/versions/${version}/reject`,
    { actor, role, reason }
  );
  return data;
}

export async function getDiscussionSummary(ideaId) {
  const { data } = await api.get(
    `/ideas/${encodeURIComponent(ideaId)}/discussion-summary`
  );
  return data;
}

export async function overrideScore(ideaId, { criterion, score, reason, actor, role }) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/override`, {
    criterion,
    score,
    reason,
    actor,
    role,
  });
  return data;
}

export async function transitionIdea(ideaId, { to, actor, role, reason = "" }) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/transition`, {
    to,
    actor,
    role,
    reason,
  });
  return data;
}

export async function addComment(ideaId, { actor, role, body, reply_to = null }) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/comments`, {
    actor,
    role,
    body,
    reply_to,
  });
  return data;
}

export async function acceptMerge(proposalId, actor, role) {
  const { data } = await api.post(`/merges/${proposalId}/accept`, { actor, role });
  return data;
}

export async function rejectMerge(proposalId, actor, role) {
  const { data } = await api.post(`/merges/${proposalId}/reject`, { actor, role });
  return data;
}

export async function saveImplementationProgress(ideaId, payload) {
  const { data } = await api.put(`/ideas/${encodeURIComponent(ideaId)}/progress`, payload);
  return data;
}

export async function startExecution(ideaId, { owner, actor, role }) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/start`, {
    owner,
    actor,
    role,
  });
  return data;
}

export async function completeMilestone(milestoneId, actor) {
  const { data } = await api.post(`/milestones/${milestoneId}/complete`, {
    actor,
    role: "owner",
  });
  return data;
}

export async function postStatusUpdate(ideaId, author, body) {
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/updates`, {
    author,
    body,
  });
  return data;
}

export async function recordImpact(impactId, { realised, basis, actor }) {
  const { data } = await api.post(`/impact/${impactId}`, {
    realised,
    basis,
    actor,
  });
  return data;
}

export async function deleteIdeaApi(ideaId, actor, role) {
  const { data } = await api.delete(`/ideas/${encodeURIComponent(ideaId)}`, {
    params: { actor, role },
  });
  return data;
}

export async function fetchDashboard() {
  const { data } = await api.get("/dashboard");
  return data;
}

export async function fetchCollabs(actor, role) {
  const { data } = await api.get("/collabs", { params: { actor, role } });
  return data;
}

export async function inviteCollab(targetId, payload) {
  const { data } = await api.post(`/collabs/${encodeURIComponent(targetId)}/invite`, payload);
  return data;
}

export async function respondToCollab(id, payload) {
  const { data } = await api.post(`/collabs/${id}/respond`, payload);
  return data;
}

export async function fetchNotifications(limit = 50) {
  const { data } = await api.get("/notifications", { params: { limit, actor: getSessionActor().actor, role: getSessionActor().backendRole } });
  return data;
}

export async function fetchPlaybooks() {
  const { data } = await api.get("/playbooks");
  return data;
}

export async function sendChatMessage(message) {
  const actor = getSessionActor();
  const { data } = await api.post("/chat", {
    message,
    actor: actor.actor,
    role: actor.backendRole,
  });
  return data;
}

export async function sendGuideMessage(ideaId, message, history, finish) {
  const { email } = getSessionActor();
  const { data } = await api.post(`/ideas/${encodeURIComponent(ideaId)}/implementation-guide`, {
    user_id: sessionStorage.getItem("userId"),
    email,
    message,
    history,
    finish,
  });
  return data;
}

export async function sendEmail(payload) {
  const { data } = await api.post("/email/send", payload);
  return data;
}
