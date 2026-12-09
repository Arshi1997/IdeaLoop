import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { useIdeas } from "../../context/IdeaContext";
import {
  Lightbulb,
  Mail,
  Lock,
  Eye,
  EyeOff
} from "lucide-react";

import "./Login.css";

function Login() {
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { users } = useIdeas();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("User");
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = (event) => {
    event.preventDefault();

    setError("");

    const user = users.find(
      (user) =>
        user.email.toLowerCase() === email.trim().toLowerCase() &&
        user.password === password &&
        user.role === role
    );

    if (!user) {
      setError("Invalid email, password or role.");
      return;
    }

    sessionStorage.setItem("userId", user.id);
    sessionStorage.setItem("name", user.name);
    sessionStorage.setItem("email", user.email);
    sessionStorage.setItem("role", user.role);
    sessionStorage.setItem("department", user.department);

    if (user.role === "Admin") {
      navigate("/admin/dashboard");
    } else {
      navigate("/user/dashboard");
    }
  };

  return (
    <div className="login-page">

      <div className="login-card">

        {/* Application Logo */}

        <div className="login-brand">

          <div className="logo-icon">
            <Lightbulb size={30} />
          </div>

          <h1>IdeaLoop AI</h1>

          <p>From Ideas to Business Impact</p>

        </div>

        <div className="login-divider"></div>

        {/* Login Heading */}

        <div className="login-heading">
          <h2>Welcome back</h2>
          <p>Sign in to your account</p>
        </div>

        {/* Login Form */}

        <form onSubmit={handleLogin}>

          <div className="form-group">

            <label htmlFor="email">
              Email Address
            </label>

            <div className="input-wrapper">

              <Mail size={18} />

              <input
                id="email"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

            </div>

          </div>

          <div className="form-group">

            <label htmlFor="password">
              Password
            </label>

            <div className="input-wrapper">

              <Lock size={18} />

              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                className="password-toggle"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword
                  ? <EyeOff size={18} />
                  : <Eye size={18} />
                }
              </button>

            </div>

          </div>

          {/* Role Selection - Demo Only */}

          <div className="form-group">

            <label htmlFor="role">
              Select Role (Demo)
            </label>

            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="User">User</option>
              <option value="Admin">Admin</option>
            </select>

          </div>
            {error && (
    <div className="login-error" role="alert">
      {error}
    </div>
  )}

          <button
            type="submit"
            className="login-button"
          >
            Sign In
          </button>

        </form>

        <p className="login-tagline">
          Innovate. Collaborate. Implement.
        </p>

      </div>

      <footer className="login-footer">
        © 2026 IdeaLoop AI | InnovateX
      </footer>

    </div>
  );
}

export default Login;
