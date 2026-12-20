import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from "../services/projectService";
import { formatDateTime } from "../utils/formatDate";
import { getErrorMessage } from "../utils/getErrorMessage";

const NAME_ERROR = "Project name must be between 2 and 60 characters.";
const plural = (count) => `${count} scan${count === 1 ? "" : "s"}`;

function ProjectCard({ project, onChanged }) {
  const [mode, setMode] = useState("view"); // view | edit | delete
  const [form, setForm] = useState({
    name: project.name,
    description: project.description || "",
  });
  const [alsoScans, setAlsoScans] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { stats } = project;

  const reset = () => {
    setMode("view");
    setError("");
    setAlsoScans(false);
    setForm({ name: project.name, description: project.description || "" });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");

    const name = form.name.trim();
    if (name.length < 2 || name.length > 60) {
      setError(NAME_ERROR);
      return;
    }

    setBusy(true);
    try {
      await updateProject(project._id, { name, description: form.description.trim() });
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setError("");
    setBusy(true);

    try {
      await deleteProject(project._id, alsoScans);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <li className="card project-card">
      {mode === "edit" ? (
        <form onSubmit={handleSave} noValidate className="form project-edit">
          <div className="field">
            <label htmlFor={`edit-name-${project._id}`}>New name</label>
            <input
              id={`edit-name-${project._id}`}
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              maxLength={60}
            />
          </div>
          <div className="field">
            <label htmlFor={`edit-description-${project._id}`}>New description</label>
            <input
              id={`edit-description-${project._id}`}
              className="input"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              maxLength={300}
            />
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <div className="project-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? "Saving..." : "Save"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3>{project.name}</h3>
          {project.description && <p className="muted">{project.description}</p>}

          <dl className="project-stats">
            <div>
              <dt>Scans</dt>
              <dd>{stats.scanCount}</dd>
            </div>
            <div>
              <dt>Latest score</dt>
              <dd>{stats.latestScore ?? "—"}</dd>
            </div>
            <div>
              <dt>Average score</dt>
              <dd>{stats.averageScore ?? "—"}</dd>
            </div>
            <div>
              <dt>Last scan</dt>
              <dd>{formatDateTime(stats.lastScanAt)}</dd>
            </div>
          </dl>

          {mode === "delete" ? (
            <div className="project-confirm" role="group" aria-label={`Delete ${project.name}`}>
              <p>
                Delete the project "{project.name}"?
                {stats.scanCount > 0 &&
                  " Its scans are kept and become unassigned, unless you choose to delete them too."}
              </p>

              {stats.scanCount > 0 && (
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={alsoScans}
                    onChange={(event) => setAlsoScans(event.target.checked)}
                  />
                  Also delete its {plural(stats.scanCount)}
                </label>
              )}

              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}

              <div className="project-actions">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleDelete}
                  disabled={busy}
                >
                  {busy ? "Deleting..." : "Delete project"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="project-actions">
              <Link to={`/history?project=${project._id}`} className="btn btn-ghost btn-sm">
                View scans
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("edit")}>
                Edit
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("delete")}>
                Delete
              </button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

export default function ProjectsPage() {
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState({ key: -1, projects: [], error: "" });
  const [form, setForm] = useState({ name: "", description: "" });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // While the saved key differs from the current one, we are still loading
  const loading = result.key !== reloadCount;
  const reload = () => setReloadCount((count) => count + 1);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await listProjects();
        if (!cancelled) {
          setResult({ key: reloadCount, projects: data.projects, error: "" });
        }
      } catch (err) {
        if (!cancelled) {
          setResult({ key: reloadCount, projects: [], error: getErrorMessage(err) });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreateError("");

    const name = form.name.trim();
    if (name.length < 2 || name.length > 60) {
      setCreateError(NAME_ERROR);
      return;
    }

    setCreating(true);
    try {
      await createProject({ name, description: form.description.trim() });
      setForm({ name: "", description: "" });
      reload();
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const { projects, error } = result;

  return (
    <>
      <h1 className="page-title">Projects</h1>
      <p className="page-sub">
        Group your scans by project. Every scan can belong to one project.
      </p>

      <form className="card project-form form" onSubmit={handleCreate} noValidate>
        <h2>New project</h2>

        {createError && (
          <div className="form-error" role="alert">
            {createError}
          </div>
        )}

        <div className="field">
          <label htmlFor="project-name">Project name</label>
          <input
            id="project-name"
            className="input"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            maxLength={60}
          />
        </div>

        <div className="field">
          <label htmlFor="project-description">Description (optional)</label>
          <input
            id="project-description"
            className="input"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            maxLength={300}
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={creating}>
          {creating ? "Creating..." : "Create project"}
        </button>
      </form>

      {error && (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="center-note" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="muted">Loading projects...</p>
        </div>
      ) : projects.length === 0 && !error ? (
        <section className="card empty-state">
          <h2>No projects yet</h2>
          <p className="muted">
            Create your first project above, then choose it when you analyze code.
          </p>
        </section>
      ) : (
        <ul className="project-list">
          {projects.map((project) => (
            <ProjectCard key={project._id} project={project} onChanged={reload} />
          ))}
        </ul>
      )}
    </>
  );
}