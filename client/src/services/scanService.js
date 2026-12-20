import api from "./api";

// Analysis can take a few seconds, so this request gets a longer timeout
export async function createScan(payload) {
  const response = await api.post("/scans", payload, { timeout: 60000 });
  return response.data;
}

export async function getScan(id) {
  const response = await api.get(`/scans/${id}`);
  return response.data;
}

export async function getScanFindings(id) {
  const response = await api.get(`/scans/${id}/findings`);
  return response.data;
}

// Asks the AI to explain findings (the backend caches the answers)
export async function explainFindings(scanId, findingIds, regenerate = false) {
  const response = await api.post(
    `/scans/${scanId}/explain`,
    { findingIds, regenerate },
    { timeout: 90000 }
  );
  return response.data;
}

// Scan history: params can have page, limit, search, sort, critical
export async function listScans(params) {
  const response = await api.get("/scans", { params });
  return response.data;
}

// Scans the revised code and compares it with the earlier scan
export async function rescanScan(id, code) {
  const response = await api.post(
    `/scans/${id}/rescan`,
    { code },
    { timeout: 60000 }
  );
  return response.data;
}

export async function compareScans(from, to) {
  const response = await api.get("/scans/compare", { params: { from, to } });
  return response.data;
}

export async function getScanHistory(id) {
  const response = await api.get(`/scans/${id}/history`);
  return response.data;
}
// Downloads the report of a scan as a file (format: "html" or "md")
export async function downloadReport(id, format) {
  const response = await api.get(`/scans/${id}/report`, {
    params: { format },
    responseType: "blob",
    timeout: 60000,
  });
  return response.data;
}