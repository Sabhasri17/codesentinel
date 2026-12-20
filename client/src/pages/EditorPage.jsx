import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import ProjectSelect from "../components/ProjectSelect";
import { useTheme } from "../context/ThemeContext";
import { createScan } from "../services/scanService";
import { getErrorMessage } from "../utils/getErrorMessage";
import {
  LANGUAGES,
  MAX_FILE_SIZE_BYTES,
  SAMPLE_CODE,
  getLanguage,
} from "../utils/languages";

export default function EditorPage() {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [languageId, setLanguageId] = useState("javascript");
  const [code, setCode] = useState(SAMPLE_CODE);
  const [fileName, setFileName] = useState("sample.js");
  const [projectId, setProjectId] = useState("");
  const [message, setMessage] = useState(null); // { type, text }
  const [analyzing, setAnalyzing] = useState(false);

  const language = getLanguage(languageId);
  const lineCount = useMemo(() => (code ? code.split("\n").length : 0), [code]);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the user pick the same file again
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const allowed = language.extensions.some((ext) => lowerName.endsWith(ext));

    if (!allowed) {
      setMessage({
        type: "error",
        text: `Unsupported file type. Allowed: ${language.extensions.join(", ")}`,
      });
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setMessage({
        type: "error",
        text: `File is too large. The limit is ${MAX_FILE_SIZE_BYTES / 1024} KB.`,
      });
      return;
    }

    try {
      const text = await file.text();

      if (text.includes("\u0000")) {
        setMessage({ type: "error", text: "This does not look like a text file." });
        return;
      }

      setCode(text);
      setFileName(file.name);
      setMessage({ type: "success", text: `Loaded ${file.name}` });
    } catch {
      setMessage({ type: "error", text: "Could not read the file. Please try again." });
    }
  };

  const handleClear = () => {
    setCode("");
    setFileName(`untitled${language.extensions[0]}`);
    setMessage(null);
  };

  const handleReset = () => {
    setCode(SAMPLE_CODE);
    setFileName("sample.js");
    setMessage(null);
  };

  const handleAnalyze = async () => {
    if (!code.trim()) {
      setMessage({ type: "error", text: "Please add some code before analyzing." });
      return;
    }

    setMessage(null);
    setAnalyzing(true);

    try {
      const payload = {
        code,
        language: languageId,
        fileName: fileName.trim() || `untitled${language.extensions[0]}`,
      };

      // The project is only sent when one is chosen
      if (projectId) payload.project = projectId;

      const data = await createScan(payload);

      navigate(`/scans/${data.scan._id}`);
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err) });
      setAnalyzing(false);
    }
  };

  return (
    <>
      <h1 className="page-title">Code Editor</h1>
      <p className="page-sub">
        Paste code or upload a file, then click Analyze Code. Your code is
        checked with static analysis and is never executed.
      </p>

      {message && (
        <div
          className={`notice notice-${message.type}`}
          role={message.type === "error" ? "alert" : "status"}
        >
          {message.text}
        </div>
      )}

      <div className="editor-toolbar">
        <div className="toolbar-group">
          <label htmlFor="language" className="visually-hidden">
            Language
          </label>
          <select
            id="language"
            className="select"
            value={languageId}
            onChange={(event) => setLanguageId(event.target.value)}
          >
            {LANGUAGES.map((item) => (
              <option key={item.id} value={item.id} disabled={!item.supported}>
                {item.label}
                {item.supported ? "" : " (coming soon)"}
              </option>
            ))}
          </select>

          <label htmlFor="file-name" className="visually-hidden">
            File name
          </label>
          <input
            id="file-name"
            className="input input-compact"
            value={fileName}
            onChange={(event) => setFileName(event.target.value)}
            maxLength={100}
            placeholder="File name"
          />

          <ProjectSelect
            id="project"
            ariaLabel="Project"
            value={projectId}
            onChange={setProjectId}
            disabled={analyzing}
          />
        </div>

        <div className="toolbar-group">
          <input
            ref={fileInputRef}
            type="file"
            accept={language.extensions.join(",")}
            onChange={handleFileChange}
            hidden
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing}
          >
            Upload file
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleReset}
            disabled={analyzing}
          >
            Reset
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleClear}
            disabled={analyzing}
          >
            Clear
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleAnalyze}
            disabled={analyzing || !code.trim()}
          >
            {analyzing ? "Analyzing..." : "Analyze Code"}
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
        <span>{lineCount} lines</span>
        <span>{code.length} characters</span>
      </div>
    </>
  );
}