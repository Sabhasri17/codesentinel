import { Link } from "react-router-dom";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import { useAuth } from "../context/AuthContext";

const FEATURES = [
  {
    icon: "🔍",
    title: "Static code analysis",
    text: "Finds undefined variables, unused variables, risky patterns and complexity issues using real analyzers such as ESLint.",
  },
  {
    icon: "💡",
    title: "AI explanations",
    text: "Every finding gets a beginner-friendly explanation, based only on what the analyzers actually found.",
  },
  {
    icon: "📊",
    title: "Transparent quality score",
    text: "A score out of 100 with a visible breakdown. It is a project-specific score, not an industry standard.",
  },
  {
    icon: "✅",
    title: "Fix verification",
    text: "Submit your revised code and see which issues are resolved, which remain and which are new.",
  },
  {
    icon: "🕒",
    title: "Scan history",
    text: "Every scan is saved, so you can track how your code quality improves over time.",
  },
  {
    icon: "📄",
    title: "Downloadable reports",
    text: "Export a report with the score, the findings and the suggested improvements.",
  },
];

const STEPS = [
  { title: "Add your code", text: "Paste code or upload a source file." },
  { title: "Run the analysis", text: "Static analyzers check the code for real issues." },
  { title: "Understand the issues", text: "Read simple explanations and corrected examples." },
  { title: "Fix and verify", text: "Submit the fixed code and compare the results." },
];

const TECH = [
  "React",
  "Vite",
  "Node.js",
  "Express",
  "MongoDB",
  "Mongoose",
  "JWT",
  "ESLint",
  "Semgrep",
  "Monaco Editor",
  "Recharts",
  "LLM API",
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="landing">
      <header className="site-header">
        <div className="container site-header-inner">
          <Logo />
          <nav className="site-nav" aria-label="Site">
            <a href="#features" className="site-link">
              Features
            </a>
            <a href="#how-it-works" className="site-link">
              How it works
            </a>
            <a href="#tech" className="site-link">
              Tech stack
            </a>
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className="btn btn-primary">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container hero-inner">
            <p className="eyebrow">AI-based bug detection and code quality analyzer</p>
            <h1 className="hero-title">Find bugs. Understand them. Fix them.</h1>
            <p className="hero-sub">
              CodeSentinel combines real static analysis with clear AI
              explanations, so students and developers can see what is wrong
              with their code and learn how to improve it.
            </p>
            <div className="hero-actions">
              {user ? (
                <Link to="/editor" className="btn btn-primary btn-lg">
                  Open code editor
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary btn-lg">
                    Get started
                  </Link>
                  <Link to="/login" className="btn btn-ghost btn-lg">
                    Log in
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        <section id="features" className="section">
          <div className="container">
            <h2 className="section-title">What CodeSentinel does</h2>
            <p className="section-sub">
              Static analysis is the source of truth. The AI only explains what
              the analyzers found.
            </p>
            <div className="feature-grid">
              {FEATURES.map((feature) => (
                <article key={feature.title} className="card feature-card">
                  <span className="feature-icon" aria-hidden="true">
                    {feature.icon}
                  </span>
                  <h3>{feature.title}</h3>
                  <p className="muted">{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="section section-alt">
          <div className="container">
            <h2 className="section-title">How it works</h2>
            <div className="steps">
              {STEPS.map((step, index) => (
                <div key={step.title} className="step">
                  <span className="step-number">{index + 1}</span>
                  <h3>{step.title}</h3>
                  <p className="muted">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="tech" className="section">
          <div className="container">
            <h2 className="section-title">Technology stack</h2>
            <p className="section-sub">A MERN-stack application with real analyzers.</p>
            <ul className="chips">
              {TECH.map((item) => (
                <li key={item} className="chip">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <p className="muted">CodeSentinel is an academic and portfolio project.</p>
        </div>
      </footer>
    </div>
  );
}