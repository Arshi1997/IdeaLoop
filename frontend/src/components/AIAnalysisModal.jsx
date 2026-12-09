import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, Check, LoaderCircle, Sparkles, X } from "lucide-react";
import { evaluationMetrics } from "../data/evaluationMetrics";
import "./AIAnalysisModal.css";

export default function AIAnalysisModal({ idea, userName, onClose }) {
  const navigate = useNavigate();
  const [complete, setComplete] = useState(false);
  const [progress, setProgress] = useState(4);

  useEffect(() => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setProgress(Math.min(94, 4 + Math.round((elapsed / 2400) * 90)));
    }, 70);
    const timeout = window.setTimeout(() => {
      window.clearInterval(interval);
      setProgress(100);
      setComplete(true);
    }, 2400);
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const topMetric = evaluationMetrics.reduce((best, metric) =>
    Number(idea.aiScores?.[metric.key] ?? 0) > Number(idea.aiScores?.[best.key] ?? 0)
      ? metric
      : best
  , evaluationMetrics[0]);

  return (
    <div className="ai-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="ai-modal" role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
        <header className="ai-modal-topbar">
          <div className="ai-brand-mark"><Bot size={19} /></div>
          <div>
            <strong>IdeaLoop AI</strong>
            <span><i /> Your idea companion</span>
          </div>
          <button className="ai-modal-close" type="button" onClick={onClose} aria-label="Close analysis">
            <X size={18} />
          </button>
        </header>

        <div className="ai-chat-body">
          <p className="ai-greeting">Hey, {userName}! <span>✨</span></p>
          <div className="ai-idea-chip"><Sparkles size={15} /> {idea.title}</div>

          {!complete ? (
            <div className="ai-thinking-card" aria-live="polite">
              <div className="ai-thinking-icon"><LoaderCircle size={21} /></div>
              <div className="ai-thinking-copy">
                <strong>IdeaLoop is analysing your idea</strong>
                <span>Looking over the details… please wait</span>
              </div>
              <div className="ai-progress-track"><span style={{ width: `${progress}%` }} /></div>
              <div className="ai-loading-dots" aria-label="Analysis in progress"><i /><i /><i /></div>
            </div>
          ) : (
            <div className="ai-result-card" aria-live="polite">
              <div className="ai-result-heading"><span><Check size={16} /></span><strong>First look complete!</strong></div>
              <p>Your idea is safely submitted for review. Here’s a quick preview of the scoring signals:</p>
              <div className="ai-highlight">
                <Sparkles size={16} />
                <span>Strongest signal so far</span>
                <strong>{topMetric.label} · {idea.aiScores?.[topMetric.key] ?? "—"}/100</strong>
              </div>
              <div className="ai-demo-note">This preview uses sample scores. Live AI analysis will be connected when an AI service is configured.</div>
            </div>
          )}
        </div>

        <footer className="ai-modal-footer">
          <span>{complete ? "Your idea is in the review queue" : "This usually takes a few seconds"}</span>
          {complete && (
            <button className="ai-done-button" type="button" onClick={() => { onClose(); navigate("/user/my-ideas"); }}>
              View my ideas <ArrowRight size={16} />
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
