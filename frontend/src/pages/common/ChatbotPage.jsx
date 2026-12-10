import BrandWordmark from "../../components/BrandWordmark";
import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { formatApiError, sendChatMessage } from "../../api/idealoopApi";
import "./ChatbotPage.css";

export default function ChatbotPage() {
  const [messages, setMessages] = useState([]);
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

  function cleanReply(text) {
    return String(text || "")
      .replace(/[*_~`]+/g, "")
      .replace(/^#{1,6}\s*/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  useEffect(() => {
    const history = historyRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, [messages, sending, error]);

  async function sendPrompt(promptText) {
    const text = promptText.trim();
    if (!text || sending) return;
    setMessages((previous) => [...previous, { sender: "user", text }]);
    setInput("");
    setSending(true);
    setError("");
    try {
      const result = await sendChatMessage(text);
      const reply = cleanReply(result.reply || "No reply returned.");
      setMessages((previous) => [...previous, { sender: "ai", text: reply }]);
      setSuggestedReplies(uiRole === "Admin"
        ? ["Approve a low-risk idea", "Request revision", "Explain the rejected ideas"]
        : ["Show my submitted ideas", "Explain the latest score", "Find similar ideas"]);
    } catch (err) {
      setError(formatApiError(err, "Unable to reach IdeaPool AI."));
      setInput((previous) => previous || text);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="copilot-page" aria-labelledby="copilot-title">
      <header className="copilot-header">
        <span className="copilot-icon"><Bot size={25} aria-hidden="true" /></span>
        <div>
          <h1 id="copilot-title"><BrandWordmark /> Copilot</h1>
          <p>Ask about submitted ideas, scores, or potential overlaps.</p>
        </div>
      </header>
      <div className="copilot-history" role="log" aria-label="Conversation" ref={historyRef}>
        {!messages.length && (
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
            <p>{text}</p>
          </article>
        ))}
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
      </div>
      <form className="copilot-compose" onSubmit={(event) => {
        event.preventDefault();
        sendPrompt(input);
      }}>
        <input aria-label="Message IdeaPool AI" placeholder="Ask IdeaPool AI…" value={input}
          onChange={(event) => setInput(event.target.value)} />
        <button type="submit" className="primary-button" disabled={sending || !input.trim()}>
          <Send size={16} aria-hidden="true" /> Send
        </button>
      </form>
    </section>
  );
}
