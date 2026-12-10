// Implementation advisor (add-on). Reuses the shared axios client; idealoopApi.js is not changed.
import { api } from "./idealoopApi";

const base = (ideaId) => `/ideas/${encodeURIComponent(ideaId)}/advisor`;

export async function fetchAdvisorSessions(ideaId) {
  const { data } = await api.get(base(ideaId));
  return data;
}

export async function askAdvisorQuestions(ideaId, actor, role) {
  const { data } = await api.post(`${base(ideaId)}/questions`, { actor, role });
  return data;
}

export async function requestAdvisorPlan(ideaId, sessionId, answers, actor, role) {
  const { data } = await api.post(`${base(ideaId)}/plan`, { session_id: sessionId, answers, actor, role });
  return data;
}

export async function acceptAdvisorPlan(ideaId, sessionId, actor, role, createMilestones) {
  const { data } = await api.post(`${base(ideaId)}/${sessionId}/accept`, {
    actor,
    role,
    create_milestones: createMilestones,
  });
  return data;
}
