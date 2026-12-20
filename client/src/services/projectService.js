import api from "./api";

export async function listProjects(params) {
  const response = await api.get("/projects", { params });
  return response.data;
}

export async function createProject(payload) {
  const response = await api.post("/projects", payload);
  return response.data;
}

export async function updateProject(id, payload) {
  const response = await api.put(`/projects/${id}`, payload);
  return response.data;
}

// By default the scans of the project are kept. Pass true to delete them too.
export async function deleteProject(id, deleteScans = false) {
  const response = await api.delete(`/projects/${id}`, {
    params: deleteScans ? { deleteScans: true } : undefined,
  });
  return response.data;
}

// Moves a scan (and its re-scans) into a project. Use null to remove the project.
export async function assignScanProject(scanId, projectId) {
  const response = await api.put(`/scans/${scanId}/project`, { project: projectId });
  return response.data;
}