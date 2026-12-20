import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { useTheme } from "../context/ThemeContext";
import { getScan, rescanScan } from "../services/scanService";
import { getErrorMessage } from "../utils/getErrorMessage";
import { getLanguage } from "../utils/languages";

function RescanEditor({ scan }) {
  const { theme } = useTheme();
  const navigate = useNavigate();

  const [code, setCode] = useState(scan.code);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const language = getLanguage(scan.language);
  const changed = code !== scan.code;

  const handleVerify = async () => {
    setError("");
    setSubmitting(true);

    try {
      const data = await rescanScan(scan._id, code);
      navigate(`/compare/${scan._id}/${data.scan._id}`);
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <>
      <Link to={`/scans/${scan._id}`} className="back-link">
        ← Back to the report
      </Link>

      <h1 className="page-title">Verify a fix</h1>
      <p className="page-sub">
        Edit {scan.fileName} below to fix the issues, then click Verify fix. The
        new code is analyzed and compared with the earlier scan (score{" "}
        {scan.score ? scan.score.total : "—"}, {scan.summary.total} issues).
      </p>

      {error && (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      )}

      <div className="editor-toolbar">
        <p className="muted">
          {changed ? "The code has changed." : "Change the code to enable verification."}
        </p>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setCode(scan.code)}
            disabled={submitting || !changed}
          >
            Reset to original
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleVerify}
            disabled={submitting || !changed || !code.trim()}
          >
            {submitting ? "Verifying..." : "Verify fix"}
          </button>
        </div>
      </div>

      <div className="editor-frame">
        <Editor
          height="100%"
          language={language.monaco}
          theme={theme === "dark" ? "vs-dark" : "light"}
          value={code}
          onChange={(value) => setCode(value ?? "")}
          loading={<p className="muted editor-loading">Loading editor...</p>}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            tabSize: 2,
            automaticLayout: true,
            scrollBeyondLastLine: false,
            padding: { top: 12 },
          }}
        />
      </div>

      <div className="editor-status" aria-live="polite">
        <span>{language.label}</span>
        <span>{code ? code.split("\n").length : 0} lines</span>
        <span>{code.length} characters</span>
      </div>
    </>
  );
}

function RescanLoader({ id }) {
  const [state, setState] = useState({ status: "loading", scan: null, error: "" });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getScan(id);
        if (!cancelled) setState({ status: "ready", scan: data.scan, error: "" });
      } catch (err) {
        if (!cancelled) {
          setState({ status: "error", scan: null, error: getErrorMessage(err) });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.status === "loading") {
    return (
      <div className="center-note" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p className="muted">Loading the scan...</p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <>
        <Link to="/history" className="back-link">
          ← Back to history
        </Link>
        <div className="notice notice-error" role="alert">
          {state.error}
        </div>
      </>
    );
  }

  return <RescanEditor scan={state.scan} />;
}

export default function RescanPage() {
  const { id } = useParams();
  // The key makes React start fresh when the scan id changes
  return <RescanLoader key={id} id={id} />;
}