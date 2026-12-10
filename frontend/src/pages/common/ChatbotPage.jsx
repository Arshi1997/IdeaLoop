import BrandWordmark from "../../components/BrandWordmark";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Bot, Download, FileText, Send, Sparkles } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { formatApiError, sendChatMessage, sendGuideMessage } from "../../api/idealoopApi";
import CopilotReply from "./CopilotReply";
import "./ChatbotPage.css";

export default function ChatbotPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const ideaId = params.get("guide");
  return <CopilotConversation key={ideaId || "general"} ideaId={ideaId} initialTitle={state?.ideaTitle} />;
}

const finishCommand = /^(?:please\s+)?(?:(?:finish|finalize)(?:\s+(?:it|(?:the\s+)?guide))?|done|(?:generate|create|download|export)\s+(?:the\s+)?(?:final\s+)?(?:(?:implementation\s+)?guide|document))(?:\s+please)?[.!]*$/i;
const docxType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function CopilotConversation({ ideaId, initialTitle }) {
  const [messages, setMessages] = useState([]);
  const [guideTitle, setGuideTitle] = useState(initialTitle);
  const [guideDownload, setGuideDownload] = useState(null);
  const [pendingGuidePrompt, setPendingGuidePrompt] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const historyRef = useRef(null);
  const uiRole = sessionStorage.getItem("role") || "User";
  const prompts = uiRole === "Admin"
    ? [
        "Which submitted ideas need my approval?",
        "What risks should I review before accepting an idea?",
        "Help me compare AI score and final admin score.",
      ]
    : [
        "Which ideas are under review?",
        "How does idea scoring work?",
        "How can I check for overlapping ideas?",
      ];
  const [suggestedReplies, setSuggestedReplies] = useState([]);
  const startGuide = useEffectEvent(() => sendPrompt("", true));

  useEffect(() => {
    if (!ideaId) return;
    const timer = window.setTimeout(() => startGuide(), 0);
    return () => window.clearTimeout(timer);
  }, [ideaId]);

  useEffect(() => {
    const history = historyRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, [messages, sending, error, guideDownload]);

  async function sendPrompt(promptText, opening = false) {
    const text = promptText.trim();
    if ((!text && !opening) || sending) return;
    if (!ideaId) setMessages((previous) => [...previous, { sender: "user", text }]);
    setInput("");
    setSending(true);
    setError("");
    try {
      if (ideaId) {
        const finish = finishCommand.test(text);
        setPendingGuidePrompt(text || (guideTitle
          ? `Can you help me create an implementation guide for "${guideTitle}"?`
          : "Can you help me create an implementation guide for this idea?"));
        const history = messages.filter((message) => !message.localOnly);
        const result = await sendGuideMessage(ideaId, text, history, finish);
        setGuideTitle(result.title);
        setGuideDownload(finish ? result : null);
        setMessages((previous) => [
          ...previous,
          { sender: "user", text: result.question || text, localOnly: finish },
          ...(!finish ? [{ sender: "ai", text: result.reply }] : []),
        ]);
        return;
      }
      const result = await sendChatMessage(text);
      const reply = result.reply?.trim() || "No reply returned.";
      setMessages((previous) => [...previous, { sender: "ai", text: reply }]);
      setSuggestedReplies(uiRole === "Admin"
        ? ["Approve a low-risk idea", "Request revision", "Explain the rejected ideas"]
        : ["Show my submitted ideas", "Explain the latest score", "Find similar ideas"]);
    } catch (err) {
      setError(formatApiError(err, "Unable to reach IdeaPool AI."));
      setInput((previous) => previous || text);
    } finally {
      setPendingGuidePrompt("");
      setSending(false);
    }
  }

  function downloadGuide() {
    const bytes = Uint8Array.from(atob(guideDownload.document), (byte) => byte.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: docxType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = guideDownload.filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="copilot-page" aria-labelledby="copilot-title">
      <header className="copilot-header">
        <span className="copilot-icon"><Bot size={25} aria-hidden="true" /></span>
        <div>
          <h1 id="copilot-title"><BrandWordmark /> Copilot</h1>
          <p>{ideaId ? "Implementation guide" : "Ask about submitted ideas, scores, or potential overlaps."}</p>
        </div>
      </header>
      {ideaId && (
        <div className="copilot-guide-bar">
          <FileText size={18} aria-hidden="true" />
          <div>
            <Link to={`/user/ideas/${encodeURIComponent(ideaId)}`}>{guideTitle || ideaId}</Link>
            <p className="muted-text">Share your requirements. Type <strong>Finish</strong> when the plan is ready.</p>
          </div>
          {messages.length > 0 && !guideDownload && (
            <button type="button" className="secondary-button" disabled={sending} onClick={() => sendPrompt("Finish")}>Finish guide</button>
          )}
        </div>
      )}
      <div className="copilot-history" role="log" aria-label="Conversation" ref={historyRef}>
        {!ideaId && !messages.length && (
          <div className="copilot-start">
            <h2>What would you like to explore?</h2>
            <div className="copilot-prompts">
              {prompts.map((prompt) => (
                <button type="button" key={prompt} onClick={() => sendPrompt(prompt)}>
                  <Sparkles size={16} aria-hidden="true" /> {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map(({ sender, text }, index) => (
          <article className={`copilot-message ${sender}`} key={index}>
            <strong>{sender === "ai" ? "IdeaPool AI" : "You"}</strong>
            {sender === "ai" ? <CopilotReply text={text} /> : <p>{text}</p>}
          </article>
        ))}
        {pendingGuidePrompt && (
          <article className="copilot-message user"><strong>You</strong><p>{pendingGuidePrompt}</p></article>
        )}
        {guideDownload && (
          <article className="copilot-message ai copilot-guide-download">
            <strong>Your implementation guide is ready</strong>
            {guideDownload.source === "conversation" && (
              <p>The AI couldn’t rewrite the final draft. This document includes the latest plan and your requests from this chat.</p>
            )}
            <button type="button" className="primary-button" onClick={downloadGuide}>
              <Download size={16} aria-hidden="true" /> Download Word document
            </button>
          </article>
        )}
        {!sending && suggestedReplies.length > 0 && (
          <div className="copilot-prompts" aria-label="Suggested replies">
            {suggestedReplies.map((reply) => (
              <button type="button" key={reply} onClick={() => sendPrompt(reply)}>
                <Sparkles size={15} /> {reply}
              </button>
            ))}
          </div>
        )}
        {sending && <p className="copilot-thinking" role="status">IdeaPool AI is thinking…</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
        {ideaId && error && !messages.length && (
          <button type="button" className="secondary-button" disabled={sending} onClick={() => sendPrompt("", true)}>
            Retry opening question
          </button>
        )}
      </div>
      <form className="copilot-compose" onSubmit={(event) => {
        event.preventDefault();
        sendPrompt(input);
      }}>
        <input aria-label="Message IdeaPool AI" placeholder={ideaId ? "Add your requirements or type Finish…" : "Ask IdeaPool AI…"} value={input}
          maxLength={ideaId ? 4000 : undefined}
          onChange={(event) => setInput(event.target.value)} />
        <button type="submit" className="primary-button" disabled={sending || !input.trim()}>
          <Send size={16} aria-hidden="true" /> Send
        </button>
      </form>
    </section>
  );
}
