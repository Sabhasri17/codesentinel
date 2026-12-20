import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import StatCard from "../components/StatCard";
import { useAuth } from "../context/AuthContext";
import { getDashboardSummary } from "../services/dashboardService";
import { formatDateTime } from "../utils/formatDate";
import { getErrorMessage } from "../utils/getErrorMessage";

export default function DashboardPage() {
  const { user } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: "" });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getDashboardSummary();
        if (!cancelled) setState({ status: "ready", data, error: "" });
      } catch (err) {
        if (!cancelled) {
          setState({ status: "error", data: null, error: getErrorMessage(err) });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const firstName = user?.name?.split(" ")[0] || "there";

  const heading = (
    <>
      <h1 className="page-title">Welcome, {firstName}</h1>
      <p className="page-sub">Your code quality overview.</p>
    </>
  );

  if (state.status === "loading") {
    return (
      <>
        {heading}
        <div className="center-note" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="muted">Loading your statistics...</p>
        </div>
      </>
    );
  }

  if (state.status === "error") {
    return (
      <>
        {heading}
        <div className="notice notice-error" role="alert">
          {state.error}
        </div>
      </>
    );
  }

  const { totals, averageScore, recentScans, chart } = state.data;

  const chartData = chart.map((item, index) => ({
    ...item,
    label: `#${index + 1}`,
  }));
  const hasScores = chartData.some((item) => item.score !== null);

  return (
    <>
      {heading}

      <section className="stat-grid" aria-label="Statistics">
        <StatCard label="Total scans" value={totals.totalScans} />
        <StatCard label="Total issues" value={totals.totalIssues} />
        <StatCard label="Critical issues" value={totals.critical} />
        <StatCard label="Warnings" value={totals.warning} />
        <StatCard label="Suggestions" value={totals.suggestion} />
        <StatCard
          label="Average quality score"
          value={averageScore === null || averageScore === undefined ? "—" : averageScore}
          hint={
            totals.scoredScans > 0
              ? `Out of 100, from ${totals.scoredScans} scored scan${
                  totals.scoredScans === 1 ? "" : "s"
                }`
              : "No scored scans yet"
          }
        />
      </section>

      {totals.totalScans === 0 ? (
        <section className="card empty-state">
          <h2>No scans yet</h2>
          <p className="muted">
            Analyze your first piece of code. Your statistics, chart and recent
            scans will appear here.
          </p>
          <Link to="/editor" className="btn btn-primary">
            Open code editor
          </Link>
        </section>
      ) : (
        <>
          <section className="card chart-card">
            <h2>Quality improvement</h2>
            <p className="muted">
              Quality score of your latest scans (up to 10), oldest to newest.
              A rising line means your code is improving.
            </p>

            {hasScores ? (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        color: "var(--text)",
                      }}
                      labelFormatter={(label, payload) =>
                        payload?.[0]?.payload?.fileName || label
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      name="Quality score"
                      stroke="#5b8def"
                      strokeWidth={2}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="muted">
                None of your scans has a score yet. Analyze some code to see
                the chart.
              </p>
            )}
          </section>

          <section className="card">
            <h2>Recent scans</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Issues</th>
                    <th>Critical</th>
                    <th>
                      <span className="visually-hidden">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recentScans.map((scan) => (
                    <tr key={scan._id}>
                      <td>{scan.fileName}</td>
                      <td>{formatDateTime(scan.createdAt)}</td>
                      <td>{scan.score ? `${scan.score.total} / 100` : "—"}</td>
                      <td>{scan.summary.total}</td>
                      <td>{scan.summary.critical}</td>
                      <td>
                        <Link to={`/scans/${scan._id}`}>View report</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}