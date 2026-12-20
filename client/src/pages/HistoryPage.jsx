import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listProjects } from "../services/projectService";
import { listScans } from "../services/scanService";
import { formatDateTime } from "../utils/formatDate";
import { getErrorMessage } from "../utils/getErrorMessage";

const PAGE_SIZE = 10;
const DEFAULT_FILTERS = { search: "", sort: "newest", critical: false, project: "" };

export default function HistoryPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // "View scans" on the Projects page opens this page with ?project=<id>
  const initialFilters = { ...DEFAULT_FILTERS, project: searchParams.get("project") || "" };

  const [form, setForm] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({
    key: "",
    scans: [],
    pagination: null,
    error: "",
  });
  const [selected, setSelected] = useState([]);
  const [projects, setProjects] = useState([]);

  // While the saved key differs from the current request, we are still loading
  const requestKey = JSON.stringify({ applied, page });
  const loading = result.key !== requestKey;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await listProjects();
        if (!cancelled) setProjects(data.projects);
      } catch {
        // Without the list the project filter only has "All" and "Unassigned"
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const params = { page, limit: PAGE_SIZE, sort: applied.sort };
        if (applied.search.trim()) params.search = applied.search.trim();
        if (applied.critical) params.critical = true;
        if (applied.project) params.project = applied.project;

        const data = await listScans(params);

        if (!cancelled) {
          setResult({
            key: requestKey,
            scans: data.scans,
            pagination: data.pagination,
            error: "",
          });
        }
      } catch (err) {
        if (!cancelled) {
          setResult({
            key: requestKey,
            scans: [],
            pagination: null,
            error: getErrorMessage(err),
          });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [applied, page, requestKey]);

  const handleSubmit = (event) => {
    event.preventDefault();
    setPage(1);
    setApplied({ ...form });
  };

  const handleReset = () => {
    setForm(DEFAULT_FILTERS);
    setApplied(DEFAULT_FILTERS);
    setPage(1);
  };

  // At most two scans can be selected (the newest choice replaces the oldest)
  const toggleSelect = (scan) => {
    setSelected((previous) => {
      if (previous.some((item) => item.id === scan._id)) {
        return previous.filter((item) => item.id !== scan._id);
      }

      const choice = {
        id: scan._id,
        createdAt: scan.createdAt,
        fileName: scan.fileName,
      };

      return previous.length >= 2 ? [previous[1], choice] : [...previous, choice];
    });
  };

  const handleCompare = () => {
    // Older scan first, so the comparison reads "before -> after"
    const [older, newer] = [...selected].sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
    );
    navigate(`/compare/${older.id}/${newer.id}`);
  };

  const { scans, pagination, error } = result;
  const hasFilters = applied.search.trim() || applied.critical || applied.project;

  return (
    <>
      <h1 className="page-title">Scan history</h1>
      <p className="page-sub">
        All your saved scans. Select two scans to compare them.
      </p>

      <form className="card history-filters" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="search">File name</label>
          <input
            id="search"
            className="input"
            value={form.search}
            onChange={(event) => setForm({ ...form, search: event.target.value })}
            placeholder="Search by file name"
            maxLength={100}
          />
        </div>

        <div className="field">
          <label htmlFor="project-filter">Project</label>
          <select
            id="project-filter"
            className="select"
            value={form.project}
            onChange={(event) => setForm({ ...form, project: event.target.value })}
          >
            <option value="">All projects</option>
            <option value="none">Unassigned</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="sort">Sort by</label>
          <select
            id="sort"
            className="select"
            value={form.sort}
            onChange={(event) => setForm({ ...form, sort: event.target.value })}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="score-high">Highest score</option>
            <option value="score-low">Lowest score</option>
          </select>
        </div>

        <label className="check-label">
          <input
            type="checkbox"
            checked={form.critical}
            onChange={(event) => setForm({ ...form, critical: event.target.checked })}
          />
          Only scans with critical issues
        </label>

        <div className="toolbar-group">
          <button type="submit" className="btn btn-primary">
            Apply
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleReset}>
            Reset
          </button>
        </div>
      </form>

      <div className="compare-bar" aria-live="polite">
        <span className="muted">
          {selected.length === 0 && "Select two scans to compare."}
          {selected.length === 1 && "Select one more scan."}
          {selected.length === 2 && "Two scans selected."}
        </span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={selected.length !== 2}
          onClick={handleCompare}
        >
          Compare selected
        </button>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="center-note" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="muted">Loading scans...</p>
        </div>
      ) : scans.length === 0 && !error ? (
        <section className="card empty-state">
          <h2>{hasFilters ? "No scans match your filters" : "No scans yet"}</h2>
          <p className="muted">
            {hasFilters
              ? "Try a different search, or reset the filters."
              : "Analyze some code and your scans will be saved here."}
          </p>
          {!hasFilters && (
            <Link to="/editor" className="btn btn-primary">
              Open code editor
            </Link>
          )}
        </section>
      ) : (
        scans.length > 0 && (
          <section className="card">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>
                      <span className="visually-hidden">Select</span>
                    </th>
                    <th>File</th>
                    <th>Project</th>
                    <th>Version</th>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Issues</th>
                    <th>Critical</th>
                    <th>
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {scans.map((scan) => (
                    <tr key={scan._id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.some((item) => item.id === scan._id)}
                          onChange={() => toggleSelect(scan)}
                          aria-label={`Select ${scan.fileName} from ${formatDateTime(
                            scan.createdAt
                          )} for comparison`}
                        />
                      </td>
                      <td>{scan.fileName}</td>
                      <td>{scan.project?.name || "—"}</td>
                      <td>v{scan.version || 1}</td>
                      <td>{formatDateTime(scan.createdAt)}</td>
                      <td>{scan.score ? `${scan.score.total} / 100` : "—"}</td>
                      <td>{scan.summary.total}</td>
                      <td>{scan.summary.critical}</td>
                      <td>
                        <Link to={`/scans/${scan._id}`}>View report</Link>
                        {" · "}
                        <Link to={`/scans/${scan._id}/rescan`}>Verify fix</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination && pagination.pages > 1 && (
              <nav className="pagination" aria-label="Pages">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </button>
                <span className="muted">
                  Page {pagination.page} of {pagination.pages} ({pagination.total}{" "}
                  scans)
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </section>
        )
      )}
    </>
  );
}