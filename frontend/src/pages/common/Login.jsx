import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lightbulb, Lock, Mail } from "lucide-react";
import { useIdeas } from "../../context/IdeaContext";
import "./Login.css";

export default function Login() {
  const { users } = useIdeas();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  function handleLogin(event) {
    event.preventDefault();
    const user = users.find((account) =>
      account.email.toLowerCase() === email.trim().toLowerCase() && account.password === password
    );
    if (!user) {
      setError("The email or password is incorrect.");
      return;
    }

    sessionStorage.setItem("userId", user.id);
    sessionStorage.setItem("name", user.name);
    sessionStorage.setItem("email", user.email);
    sessionStorage.setItem("role", user.role);
    sessionStorage.setItem("department", user.department);
    navigate(user.role === "Admin" ? "/admin/dashboard" : "/user/dashboard");
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <span className="login-logo"><Lightbulb size={27} aria-hidden="true" /></span>
          <h1>IdeaLoop AI</h1>
          <p>Submit ideas, get feedback, and track what moves into implementation.</p>
        </div>
        <form className="login-form" onSubmit={handleLogin} onChange={() => setError("")}>
          <header className="login-heading">
            <h2>Sign in</h2>
            <p>Use your IdeaLoop account to continue.</p>
          </header>
          <div className="login-field">
            <label htmlFor="email">Email address</label>
            <div className="login-input">
              <Mail size={18} aria-hidden="true" />
              <input id="email" type="email" autoComplete="username" placeholder="you@company.com"
                value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
          </div>
          <div className="login-field">
            <label htmlFor="password">Password</label>
            <div className="login-input">
              <Lock size={18} aria-hidden="true" />
              <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
                value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="login-button" type="submit">Sign in <ArrowRight size={17} aria-hidden="true" /></button>
        </form>
      </div>
    </main>
  );
}
