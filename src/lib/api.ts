import type { Task, TaskPayload, User, Attachment } from "../types";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:3000/api").replace(/\/$/, "");

const buildHeaders = (userId?: string, extra?: HeadersInit) => {
  const headers = new Headers(extra);

  if (userId) {
    headers.set("x-user-id", userId);
  }

  return headers;
};

async function request<T>(path: string, options: RequestInit = {}, userId?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: buildHeaders(userId, options.headers),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ message: "Request failed" }));
    throw new Error(payload.message || "Request failed");
  }

  return response.json() as Promise<T>;
}

export const api = {
  authWithGoogle: (credential: string, role = "", team = "") =>
    request<{ user: User }>(
      "/auth/google",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential, role, team }),
      },
    ),

  getMe: (userId: string) =>
    request<{ user: User }>("/auth/me", { method: "GET" }, userId),

  getTasks: (userId: string) => request<{ tasks: Task[] }>("/tasks", { method: "GET" }, userId),

  createTask: (userId: string, payload: TaskPayload) =>
    request<{ task: Task }>(
      "/tasks",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
      userId,
    ),

  updateTask: (userId: string, taskId: string, payload: TaskPayload) =>
    request<{ task: Task }>(
      `/tasks/${taskId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
      userId,
    ),

  deleteTask: (userId: string, taskId: string) =>
    request<{ message: string }>(`/tasks/${taskId}`, { method: "DELETE" }, userId),

  uploadAttachment: async (userId: string, file: File, kind: "screenshot" | "document" | "feedback") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);

    return request<{ attachment: Attachment }>(
      "/uploads",
      {
        method: "POST",
        body: formData,
      },
      userId,
    );
  },
};
