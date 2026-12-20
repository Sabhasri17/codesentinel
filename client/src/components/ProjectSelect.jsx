import { useEffect, useState } from "react";
import { listProjects } from "../services/projectService";

// A drop-down with the projects of the user. The caller gives the label.
export default function ProjectSelect({
  id,
  ariaLabel,
  value,
  onChange,
  disabled = false,
  noneLabel = "No project",
}) {
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await listProjects();
        if (!cancelled) setProjects(data.projects);
      } catch {
        // Without the list the drop-down still has "No project", so nothing else to do
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <select
      id={id}
      aria-label={ariaLabel}
      className="select"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    >
      <option value="">{noneLabel}</option>
      {projects.map((project) => (
        <option key={project._id} value={project._id}>
          {project.name}
        </option>
      ))}
    </select>
  );
}