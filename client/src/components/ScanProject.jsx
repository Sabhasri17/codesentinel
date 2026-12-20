import { useState } from "react";
import { assignScanProject } from "../services/projectService";
import { getErrorMessage } from "../utils/getErrorMessage";
import ProjectSelect from "./ProjectSelect";

const plural = (count) => `${count} scan${count === 1 ? "" : "s"}`;

// Shows the project of a scan and lets the user move it (with all its re-scans)
export default function ScanProject({ scanId, project }) {
  const [value, setValue] = useState(project?._id || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  const handleChange = async (next) => {
    const previous = value;
    setValue(next);
    setSaving(true);
    setMessage(null);

    try {
      const data = await assignScanProject(scanId, next || null);
      const count = data.updated ?? 1;

      setMessage({
        type: "success",
        text: next
          ? `Moved to the project "${data.project.name}" (${plural(count)} in this chain).`
          : `Removed from its project (${plural(count)} in this chain).`,
      });
    } catch (err) {
      setValue(previous);
      setMessage({ type: "error", text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="scan-project">
      <label htmlFor="scan-project" className="scan-project-label">
        Project
      </label>
      <ProjectSelect
        id="scan-project"
        value={value}
        onChange={handleChange}
        disabled={saving}
      />
      {message && (
        <span
          className={`scan-project-message scan-project-${message.type}`}
          role={message.type === "error" ? "alert" : "status"}
        >
          {message.text}
        </span>
      )}
    </div>
  );
}