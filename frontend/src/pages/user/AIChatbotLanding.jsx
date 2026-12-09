import { Link } from "react-router-dom";
import { Bot, Sparkles } from "lucide-react";

export default function AIChatbotLanding() {
  return (
    <section className="ai-chatbot-landing">
      <span className="ai-landing-orbit orbit-one" />
      <span className="ai-landing-orbit orbit-two" />
      <div className="ai-landing-icon"><Bot size={30} /></div>
      <p className="ai-landing-eyebrow"><Sparkles size={14} /> YOUR IDEA COMPANION</p>
      <h1>Let’s think it through together.</h1>
      <p className="ai-landing-copy">Submit an idea and IdeaLoop will open a friendly analysis chat right away, with a first-look score preview and next steps.</p>
      <Link className="primary-button" to="/user/new-idea">Start with a new idea <Sparkles size={16} /></Link>
      <small>Analysis preview currently uses clearly labeled sample data.</small>
    </section>
  );
}
