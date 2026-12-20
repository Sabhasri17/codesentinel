import { useState } from "react";
import { downloadReport } from "../services/scanService";
import { getDownloadErrorMessage } from "../utils/getErrorMessage";
import { reportFileName, saveBlob } from "../utils/saveBlob";

const FORMATS = [
  { id: "html", label: "Download report (HTML)", extension: "html" },
  { id: "md", label: "Download report (Markdown)", extension: "md" },
];

export default function ReportButtons({ scanId, fileName, version }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const handleDownload = async (format) => {
    setBusy(format.id);
    setError("");

    try {
      const blob = await downloadReport(scanId, format.id);
      saveBlob(blob, reportFileName(fileName, version, format.extension));
    } catch (err) {
      setError(await getDownloadErrorMessage(err));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="report-buttons">
      <div className="scan-actions-buttons">
        {FORMATS.map((format) => (
          <button
            key={format.id}
            type="button"
            className="btn btn-ghost"
            onClick={() => handleDownload(format)}
            disabled={busy !== ""}
          >
            {busy === format.id ? "Preparing..." : format.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="notice notice-error report-error" role="alert">
          {error}
        </div>
      )}

      <p className="muted report-hint">
        To get a PDF, open the HTML report and press Ctrl + P, then choose Save as PDF.
      </p>
    </div>
  );
}