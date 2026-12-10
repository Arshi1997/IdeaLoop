// Implementation advisor panel (add-on). Shown on the Execution tab of approved ideas.
// Step 1: the AI asks a few questions. Step 2: answers in, implementation guide out. Step 3: accept.
import { useEffect, useState } from "react";
import { Check, ClipboardCopy, Compass, RefreshCw, Sparkles } from "lucide-react";

import toast from "./toast";
import { formatApiError } from "../api/idealoopApi";
import {
  acceptAdvisorPlan,
  askAdvisorQuestions,
  fetchAdvisorSessions,
  requestAdvisorPlan,
} from "../api/advisorApi";
import "./ImplementationAdvisor.css";

function Guide({ guide }) {
  const copy = async (text, name) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${name} copied.`);
    } catch {
      toast.error("Copy failed; select the code and copy it manually.");
    }
  };

  return (
    <div className="advisor-guide">
      <p>
        <span className={`advisor-type ${guide.idea_type}`}>
          {guide.idea_type === "technical" ? "Technical idea" : "Process idea"}
        </span>
      </p>
      <p className="advisor-summary">{guide.summary}</p>
      <p>
        <strong>Budget:</strong> {guide.budget_estimate}
      </p>

      {guide.resources?.length > 0 && (
        <>
          <h4>Resources</h4>
          <ul>
            {guide.resources.map((r, i) => (
              <li key={i}>
                <strong>{r.role}</strong>: {r.effort}
                {r.note ? ` (${r.note})` : ""}
              </li>
            ))}
          </ul>
        </>
      )}

      {guide.tools?.length > 0 && (
        <p>
          <strong>Tools:</strong> {guide.tools.join(", ")}
        </p>
      )}

      <h4>Steps</h4>
      <ol className="advisor-steps">
        {guide.steps.map((st, i) => (
          <li key={i}>
            <strong>{st.title}</strong> <span className="muted-text">({st.weeks} wk)</span>
            <div>{st.deliverable}</div>
          </li>
        ))}
      </ol>

      {guide.tech_stack?.length > 0 && (
        <>
          <h4>Tech stack</h4>
          <div className="table-wrapper">
            <table className="evaluation-table">
              <thead>
                <tr>
                  <th>Layer</th>
                  <th>Choice</th>
                  <th>Why</th>
                </tr>
              </thead>
              <tbody>
                {guide.tech_stack.map((t, i) => (
                  <tr key={i}>
                    <td>{t.layer}</td>
                    <td>
                      <strong>{t.choice}</strong>
                    </td>
                    <td>{t.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {guide.starter_code?.length > 0 && (
        <>
          <h4>Starter code</h4>
          <p className="muted-text">A starting point for engineers to review, not production code.</p>
          {guide.starter_code.map((f, i) => (
            <details key={i} className="advisor-code" open={i === 0}>
              <summary>
                {f.filename} <span className="muted-text">({f.language})</span>
              </summary>
              <button type="button" className="secondary-button advisor-copy" onClick={() => copy(f.content, f.filename)}>
                <ClipboardCopy size={14} /> Copy
              </button>
              <pre>
                <code>{f.content}</code>
              </pre>
            </details>
          ))}
        </>
      )}

      {guide.risks?.length > 0 && (
        <>
          <h4>Risks</h4>
          <ul>
            {guide.risks.map((r, i) => (
              <li key={i}>
                <strong>{r.risk}</strong>: {r.mitigation}
              </li>
            ))}
          </ul>
        </>
      )}

      {guide.open_questions?.length > 0 && (
        <>
          <h4>Still to decide</h4>
          <ul>
            {guide.open_questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function ImplementationAdvisor({ ideaId, actor, role, hasMilestones, onChanged, initialSession = null }) {
  const [session, setSession] = useState(initialSession);
  const [answers, setAnswers] = useState({});
  const [createMilestones, setCreateMilestones] = useState(!hasMilestones);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchAdvisorSessions(ideaId)
      .then((rows) => {
        if (active) setSession(rows[0] || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ideaId]);

  const run = async (fn, successMsg) => {
    setBusy(true);
    setError("");
    try {
      const result = await fn();
      setSession(result);
      if (successMsg) toast.success(successMsg);
      return result;
    } catch (err) {
      const msg = formatApiError(err, "Advisor request failed.");
      setError(msg);
      toast.error(msg);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    setAnswers({});
    return run(() => askAdvisorQuestions(ideaId, actor, role), "The advisor has a few questions.");
  };

  const plan = () => {
    if (!Object.values(answers).some((a) => String(a || "").trim())) {
      toast.error("Answer at least one question so the plan fits your situation.");
      return;
    }
    run(() => requestAdvisorPlan(ideaId, session.session_id, answers, actor, role), "Implementation guide ready.");
  };

  const accept = async () => {
    const result = await run(
      () => acceptAdvisorPlan(ideaId, session.session_id, actor, role, createMilestones && !hasMilestones),
      "Implementation guide accepted."
    );
    if (result?.milestones_created) {
      toast.success(`${result.milestones_created} milestones created.`);
      onChanged?.();
    }
  };

  return (
    <div className="version-item advisor-panel">
      <div className="section-header" style={{ marginBottom: "8px" }}>
        <h3>
          <Compass size={18} style={{ verticalAlign: "middle", marginRight: "6px" }} />
          Implementation advisor
        </h3>
        {session && (
          <button type="button" className="secondary-button" disabled={busy} onClick={start}>
            <RefreshCw size={14} /> Start over
          </button>
        )}
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {!session && (
        <>
          <p className="muted-text">
            The AI asks a few questions about where and how this idea will be implemented, then plans the
            resources, steps, tech stack and starter code.
          </p>
          <div className="form-actions">
            <button type="button" className="primary-button" disabled={busy} onClick={start}>
              <Sparkles size={16} /> {busy ? "Preparing questions..." : "Plan implementation with AI"}
            </button>
          </div>
        </>
      )}

      {session?.status === "questions" && (
        <>
          <p className="muted-text">Answer what you can; anything left blank is listed as still to decide.</p>
          {session.questions.map((q) => (
            <div className="field" key={q.id}>
              <label htmlFor={`adv-${q.id}`}>{q.question}</label>
              <small className="muted-text advisor-why">{q.why}</small>
              <input
                id={`adv-${q.id}`}
                list={q.options?.length ? `adv-${q.id}-options` : undefined}
                value={answers[q.id] || ""}
                disabled={busy}
                placeholder={q.options?.length ? "Choose or type your own" : "Your answer"}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              />
              {q.options?.length > 0 && (
                <datalist id={`adv-${q.id}-options`}>
                  {q.options.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              )}
            </div>
          ))}
          <div className="form-actions">
            <button type="button" className="primary-button" disabled={busy} onClick={plan}>
              <Sparkles size={16} /> {busy ? "Writing the guide..." : "Generate implementation guide"}
            </button>
          </div>
        </>
      )}

      {session?.guide && (session.status === "planned" || session.status === "accepted") && (
        <>
          <Guide guide={session.guide} />
          {session.status === "planned" ? (
            <div className="form-actions advisor-accept">
              <label className="advisor-check">
                <input
                  type="checkbox"
                  checked={createMilestones && !hasMilestones}
                  disabled={busy || hasMilestones}
                  onChange={(e) => setCreateMilestones(e.target.checked)}
                />
                {hasMilestones ? "Milestones already exist" : "Create milestones from these steps"}
              </label>
              <button type="button" className="primary-button" disabled={busy} onClick={accept}>
                <Check size={16} /> Accept plan
              </button>
            </div>
          ) : (
            <p className="muted-text">Accepted by {session.accepted_by}.</p>
          )}
        </>
      )}
    </div>
  );
}
