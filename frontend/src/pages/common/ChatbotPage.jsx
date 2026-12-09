import { useEffect, useState } from "react";
import { Bot, Send } from "lucide-react";

import {
  fetchPlaybooks,
  formatApiError,
  sendChatMessage,
} from "../../api/idealoopApi";

function ChatbotPage() {
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Hi! I'm the IdeaLoop AI copilot. Ask me to list ideas, check overlaps, evaluate an idea, or explain how our playbooks work.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [playbooks, setPlaybooks] = useState([]);

  useEffect(() => {
    fetchPlaybooks()
      .then((res) => setPlaybooks(Array.isArray(res) ? res : []))
      .catch(() => {});
  }, []);

  const sendPrompt = async (promptText) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) {
      return;
    }
    setMessages((prev) => [...prev, { sender: "user", text: trimmed }]);
    setInput("");
    setSending(true);
    try {
      const res = await sendChatMessage(trimmed);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: res.reply || "No reply returned." },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: `Error: ${formatApiError(err, "Unable to reach AI copilot.")}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>IdeaLoop AI Copilot</h1>
          <p>Chat with the Agno playbook agent connected to the IdeaLoop database.</p>
        </div>
      </div>

      {playbooks.length > 0 && (
        <div className="content-card" style={{ padding: "14px 18px" }}>
          <strong style={{ fontSize: "13px" }}>Loaded Playbooks: </strong>
          <span className="muted-text">
            {playbooks.map((p) => p.name).join(" • ")}
          </span>
        </div>
      )}

      <section className="content-card">
        <div className="chat-messages">
          {messages.map((m, idx) => (
            <div key={idx} className={`chat-bubble ${m.sender}`}>
              <div className="chat-role">
                {m.sender === "ai" ? (
                  <>
                    <Bot size={15} /> IdeaLoop AI
                  </>
                ) : (
                  "You"
                )}
              </div>
              <pre className="chat-text">{m.text}</pre>
            </div>
          ))}
        </div>

        <form
          className="table-toolbar"
          style={{ marginTop: "16px", marginBottom: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
        >
          <div className="search-field">
            <input
              aria-label="Message IdeaLoop AI"
              placeholder="Ask about ideas, scores, overlaps, or playbooks..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="primary-button"
            disabled={sending || !input.trim()}
          >
            <Send size={15} />
            {sending ? "Thinking..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}

export default ChatbotPage;
