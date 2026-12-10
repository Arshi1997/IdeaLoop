import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ChartNoAxesCombined, Compass, Eye, EyeOff, Lightbulb, Lock, Mail, Sparkles, Users } from "lucide-react";
import { authenticateUser, formatApiError } from "../../api/idealoopApi";
import BrandWordmark from "../../components/BrandWordmark";
import "./Login.css";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [capsLock, setCapsLock] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();
    try {
      const user = await authenticateUser(email.trim(), password);
      localStorage.removeItem("idealoop-users");
      localStorage.removeItem("idealoop-projects");
      sessionStorage.setItem("userId", user.id || user.email);
      sessionStorage.setItem("name", user.name);
      sessionStorage.setItem("email", user.email);
      sessionStorage.setItem("role", user.role);
      sessionStorage.setItem("department", user.department || "");
      navigate(user.role === "Admin" ? "/admin/dashboard" : "/user/dashboard");
    } catch (loginError) {
      setError(formatApiError(loginError, "Unable to sign in. Check your connection and try again."));
    }
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-wordmark">
            <span className="login-logo"><Lightbulb size={23} aria-hidden="true" /></span>
            <span className="login-brand-text">
              <strong><BrandWordmark /></strong>
              <em>AI Powered ideathon platform</em>
            </span>
          </div>
          <div className="login-intro">
            <h1>Give good ideas a place to grow.</h1>
            <p>Share proposals, work with teammates, and track approved ideas through delivery.</p>
          </div>
          <ul className="login-workflow" aria-label="IdeaPool workflow">
            <li><Compass size={17} aria-hidden="true" /> Explore</li>
            <li><Lightbulb size={17} aria-hidden="true" /> Submit</li>
            <li><Sparkles size={17} aria-hidden="true" /> Get insights</li>
            <li><Users size={17} aria-hidden="true" /> Collaborate</li>
            <li><ChartNoAxesCombined size={17} aria-hidden="true" /> Track</li>
          </ul>
        </div>
        <form className="login-form" onSubmit={handleLogin} onChange={() => setError("")}>
          <header className="login-heading">
            <h2>Welcome back</h2>
            <p>Sign in to your IdeaPool workspace.</p>
          </header>
          <div className="login-field">
            <label htmlFor="email">Email address</label>
            <div className="login-input">
              <Mail size={18} aria-hidden="true" />
              <input id="email" name="username" type="email" autoComplete="username" placeholder="you@company.com"
                value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
          </div>
          <div className="login-field">
            <label htmlFor="password">Password</label>
            <div className="login-input">
              <Lock size={18} aria-hidden="true" />
              <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
                value={password} onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
                onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
                onBlur={() => setCapsLock(false)} required />
              <button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {capsLock && <p className="login-caps" role="status">Caps Lock is on.</p>}
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="login-button" type="submit">Sign in <ArrowRight size={17} aria-hidden="true" /></button>
        </form>
      </div>
    </main>
  );
}
