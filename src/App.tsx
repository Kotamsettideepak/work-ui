import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";

import { api } from "./lib/api";
import type {
  Attachment,
  BlockerItem,
  DescriptionVersion,
  DiscussionItem,
  ProgressItem,
  RepoItem,
  Task,
  TaskPayload,
  User,
} from "./types";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
let googleScriptPromise: Promise<void> | null = null;
let initializedGoogleClientId: string | null = null;

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const emptyTask = (): TaskPayload => ({
  taskName: "",
  jiraTicketUrl: "",
  detailedDescriptionVersions: [{ versionTitle: "Version 1", changedOn: "", description: "" }],
  discussions: [{ discussedWith: "", discussion: "", screenshots: [] }],
  reposWorkedOn: [{ repoName: "", purpose: "" }],
  givenDate: "",
  startedDate: "",
  expectedDeadline: "",
  completedOn: "",
  prReviewDate: "",
  productionDate: "",
  numberOfDaysNeeded: null,
  numberOfDaysTaken: null,
  blockers: [{ date: "", reason: "" }],
  dailyProgress: [{ date: "", progress: "" }],
  appreciatedBy: "",
  appreciationDate: "",
  appreciationDescription: "",
  appreciationScreenshots: [],
  additionalNotes: "",
});

const toDateInput = (value?: string) => (value ? value.slice(0, 10) : "");

const toFormPayload = (task: Task): TaskPayload => ({
  ...emptyTask(),
  ...task,
  givenDate: toDateInput(task.givenDate),
  startedDate: toDateInput(task.startedDate),
  expectedDeadline: toDateInput(task.expectedDeadline),
  completedOn: toDateInput(task.completedOn),
  prReviewDate: toDateInput(task.prReviewDate),
  productionDate: toDateInput(task.productionDate),
  appreciationDate: toDateInput(task.appreciationDate),
  detailedDescriptionVersions:
    task.detailedDescriptionVersions?.length > 0
      ? task.detailedDescriptionVersions.map((item) => ({
          versionTitle: item.versionTitle || "",
          changedOn: toDateInput(item.changedOn),
          description: item.description || "",
        }))
      : [{ versionTitle: "Version 1", changedOn: "", description: "" }],
  discussions:
    task.discussions?.length > 0
      ? task.discussions.map((item) => ({
          discussedWith: item.discussedWith || "",
          discussion: item.discussion || "",
          screenshots: item.screenshots || [],
        }))
      : [{ discussedWith: "", discussion: "", screenshots: [] }],
  reposWorkedOn:
    task.reposWorkedOn?.length > 0
      ? task.reposWorkedOn.map((item) => ({
          repoName: item.repoName || "",
          purpose: item.purpose || "",
        }))
      : [{ repoName: "", purpose: "" }],
  blockers:
    task.blockers?.length > 0
      ? task.blockers.map((item) => ({
          date: toDateInput(item.date),
          reason: item.reason || "",
        }))
      : [{ date: "", reason: "" }],
  dailyProgress:
    task.dailyProgress?.length > 0
      ? task.dailyProgress.map((item) => ({
          date: toDateInput(item.date),
          progress: item.progress || "",
        }))
      : [{ date: "", progress: "" }],
});

function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [form, setForm] = useState<TaskPayload>(emptyTask);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const loadTasks = async () => {
      try {
        setLoading(true);
        setError("");
        const { tasks: nextTasks } = await api.getTasks(currentUser.id);
        setTasks(nextTasks);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to load tasks");
      } finally {
        setLoading(false);
      }
    };

    loadTasks();
  }, [currentUser]);

  const filteredTasks = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) {
      return tasks;
    }

    return tasks.filter((task) =>
      [task.taskName, task.jiraTicketUrl, ...task.reposWorkedOn.map((item) => item.repoName)]
        .join(" ")
        .toLowerCase()
        .includes(value),
    );
  }, [tasks, query]);

  const handleGoogleAuth = async (credential: string) => {
    try {
      setLoading(true);
      setError("");
      const { user } = await api.authWithGoogle(credential);
      setCurrentUser(user);
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Google sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const target = event.target;
    const { name } = target;
    const value =
      target instanceof HTMLInputElement && target.type === "number"
        ? target.value
          ? Number(target.value)
          : null
        : target.value;

    setForm((current) => ({ ...current, [name]: value }));
  };

  const updateVersion = (index: number, key: keyof DescriptionVersion, value: string) => {
    setForm((current) => ({
      ...current,
      detailedDescriptionVersions: current.detailedDescriptionVersions.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const addVersion = () => {
    setForm((current) => ({
      ...current,
      detailedDescriptionVersions: [
        ...current.detailedDescriptionVersions,
        { versionTitle: `Version ${current.detailedDescriptionVersions.length + 1}`, changedOn: "", description: "" },
      ],
    }));
  };

  const removeVersion = (index: number) => {
    setForm((current) => ({
      ...current,
      detailedDescriptionVersions:
        current.detailedDescriptionVersions.filter((_, itemIndex) => itemIndex !== index) || [],
    }));
  };

  const updateDiscussion = (index: number, key: keyof DiscussionItem, value: string) => {
    setForm((current) => ({
      ...current,
      discussions: current.discussions.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const addDiscussion = () => {
    setForm((current) => ({
      ...current,
      discussions: [...current.discussions, { discussedWith: "", discussion: "", screenshots: [] }],
    }));
  };

  const removeDiscussion = (index: number) => {
    setForm((current) => ({
      ...current,
      discussions: current.discussions.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const updateRepo = (index: number, key: keyof RepoItem, value: string) => {
    setForm((current) => ({
      ...current,
      reposWorkedOn: current.reposWorkedOn.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const addRepo = () => {
    setForm((current) => ({
      ...current,
      reposWorkedOn: [...current.reposWorkedOn, { repoName: "", purpose: "" }],
    }));
  };

  const removeRepo = (index: number) => {
    setForm((current) => ({
      ...current,
      reposWorkedOn: current.reposWorkedOn.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const updateBlocker = (index: number, key: keyof BlockerItem, value: string) => {
    setForm((current) => ({
      ...current,
      blockers: current.blockers.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const addBlocker = () => {
    setForm((current) => ({
      ...current,
      blockers: [...current.blockers, { date: "", reason: "" }],
    }));
  };

  const removeBlocker = (index: number) => {
    setForm((current) => ({
      ...current,
      blockers: current.blockers.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const updateProgress = (index: number, key: keyof ProgressItem, value: string) => {
    setForm((current) => ({
      ...current,
      dailyProgress: current.dailyProgress.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const addProgress = () => {
    setForm((current) => ({
      ...current,
      dailyProgress: [...current.dailyProgress, { date: "", progress: "" }],
    }));
  };

  const removeProgress = (index: number) => {
    setForm((current) => ({
      ...current,
      dailyProgress: current.dailyProgress.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const uploadDiscussionScreenshot = async (discussionIndex: number, file: File) => {
    if (!currentUser) {
      return;
    }

    try {
      const { attachment } = await api.uploadAttachment(currentUser.id, file, "screenshot");
      setForm((current) => ({
        ...current,
        discussions: current.discussions.map((item, itemIndex) =>
          itemIndex === discussionIndex
            ? { ...item, screenshots: [...item.screenshots, attachment] }
            : item,
        ),
      }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed");
    }
  };

  const removeDiscussionScreenshot = (discussionIndex: number, publicId: string) => {
    setForm((current) => ({
      ...current,
      discussions: current.discussions.map((item, itemIndex) =>
        itemIndex === discussionIndex
          ? { ...item, screenshots: item.screenshots.filter((shot) => shot.publicId !== publicId) }
          : item,
      ),
    }));
  };

  const uploadAppreciationScreenshot = async (file: File) => {
    if (!currentUser) {
      return;
    }

    try {
      const { attachment } = await api.uploadAttachment(currentUser.id, file, "feedback");
      setForm((current) => ({
        ...current,
        appreciationScreenshots: [...current.appreciationScreenshots, attachment],
      }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed");
    }
  };

  const removeAppreciationScreenshot = (publicId: string) => {
    setForm((current) => ({
      ...current,
      appreciationScreenshots: current.appreciationScreenshots.filter((item) => item.publicId !== publicId),
    }));
  };

  const resetForm = () => {
    setForm(emptyTask());
    setEditingTaskId(null);
  };

  const handleSubmit = async () => {
    if (!currentUser) {
      return;
    }

    if (!form.taskName.trim()) {
      setError("Task name is required");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload: TaskPayload = {
        ...form,
        detailedDescriptionVersions: form.detailedDescriptionVersions.filter(
          (item) => item.versionTitle.trim() || item.changedOn || item.description.trim(),
        ),
        discussions: form.discussions.filter(
          (item) => item.discussedWith.trim() || item.discussion.trim() || item.screenshots.length,
        ),
        reposWorkedOn: form.reposWorkedOn.filter(
          (item) => item.repoName.trim() || item.purpose.trim(),
        ),
        blockers: form.blockers.filter((item) => item.date || item.reason.trim()),
        dailyProgress: form.dailyProgress.filter((item) => item.date || item.progress.trim()),
      };

      if (editingTaskId) {
        const { task } = await api.updateTask(currentUser.id, editingTaskId, payload);
        setTasks((current) => current.map((item) => (item._id === task._id ? task : item)));
      } else {
        const { task } = await api.createTask(currentUser.id, payload);
        setTasks((current) => [task, ...current]);
      }

      resetForm();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save task");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (task: Task) => {
    setForm(toFormPayload(task));
    setEditingTaskId(task._id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteTask = async (taskId: string) => {
    if (!currentUser || !window.confirm("Delete this task?")) {
      return;
    }

    try {
      await api.deleteTask(currentUser.id, taskId);
      setTasks((current) => current.filter((item) => item._id !== taskId));
      if (editingTaskId === taskId) {
        resetForm();
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete task");
    }
  };

  if (!currentUser) {
    return (
      <AuthScreen
        loading={loading}
        error={error}
        googleClientId={GOOGLE_CLIENT_ID}
        onCredential={handleGoogleAuth}
      />
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 text-slate-900">
      <div className="mb-6 flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Work Log</h1>
          <p className="mt-1 text-sm text-slate-600">Only the fields you actually want.</p>
        </div>
        <div className="text-sm text-slate-600">
          <div>{currentUser.name}</div>
          <div>{currentUser.email}</div>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">{editingTaskId ? "Edit task" : "Add task"}</h2>
              <p className="text-sm text-slate-500">Simple structure, section by section.</p>
            </div>
            {editingTaskId ? (
              <button type="button" onClick={resetForm} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                Cancel
              </button>
            ) : null}
          </div>

          <div className="space-y-6">
            <Section title="Task">
              <Input label="Task Name" name="taskName" value={form.taskName} onChange={handleChange} />
              <Input label="Jira Ticket (url)" name="jiraTicketUrl" value={form.jiraTicketUrl} onChange={handleChange} />
            </Section>

            <Section title="Description (versions)">
              <div className="flex justify-end">
                <button type="button" onClick={addVersion} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  Add version
                </button>
              </div>
              {form.detailedDescriptionVersions.map((item, index) => (
                <Card key={`version-${index}`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Version name" value={item.versionTitle} onChange={(e) => updateVersion(index, "versionTitle", e.target.value)} />
                    <Input label="Date" type="date" value={item.changedOn} onChange={(e) => updateVersion(index, "changedOn", e.target.value)} />
                  </div>
                  <TextArea label="Description" value={item.description} onChange={(e) => updateVersion(index, "description", e.target.value)} />
                  <button type="button" onClick={() => removeVersion(index)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600">
                    Remove version
                  </button>
                </Card>
              ))}
            </Section>

            <Section title="Discussion">
              <div className="flex justify-end">
                <button type="button" onClick={addDiscussion} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  Add discussion
                </button>
              </div>
              {form.discussions.map((item, index) => (
                <Card key={`discussion-${index}`}>
                  <Input label="With whom" value={item.discussedWith} onChange={(e) => updateDiscussion(index, "discussedWith", e.target.value)} />
                  <TextArea label="What discussion" value={item.discussion} onChange={(e) => updateDiscussion(index, "discussion", e.target.value)} />
                  <UploadList
                    label="Discussion screenshots"
                    items={item.screenshots}
                    onUpload={(file) => uploadDiscussionScreenshot(index, file)}
                    onRemove={(publicId) => removeDiscussionScreenshot(index, publicId)}
                  />
                  <button type="button" onClick={() => removeDiscussion(index)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600">
                    Remove discussion
                  </button>
                </Card>
              ))}
            </Section>

            <Section title="Repos I worked on">
              <div className="flex justify-end">
                <button type="button" onClick={addRepo} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  Add repo
                </button>
              </div>
              {form.reposWorkedOn.map((item, index) => (
                <Card key={`repo-${index}`}>
                  <Input label="Repo name" value={item.repoName} onChange={(e) => updateRepo(index, "repoName", e.target.value)} />
                  <TextArea label="Small description / purpose" value={item.purpose} onChange={(e) => updateRepo(index, "purpose", e.target.value)} />
                  <button type="button" onClick={() => removeRepo(index)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600">
                    Remove repo
                  </button>
                </Card>
              ))}
            </Section>

            <Section title="Dates">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Given date" type="date" name="givenDate" value={form.givenDate} onChange={handleChange} />
                <Input label="Started date" type="date" name="startedDate" value={form.startedDate} onChange={handleChange} />
                <Input label="Estimated deadline" type="date" name="expectedDeadline" value={form.expectedDeadline} onChange={handleChange} />
                <Input label="Completed on" type="date" name="completedOn" value={form.completedOn} onChange={handleChange} />
                <Input label="PR review date" type="date" name="prReviewDate" value={form.prReviewDate} onChange={handleChange} />
                <Input label="Production date" type="date" name="productionDate" value={form.productionDate} onChange={handleChange} />
              </div>
            </Section>

            <Section title="Days">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Number of days needed" type="number" name="numberOfDaysNeeded" value={form.numberOfDaysNeeded ?? ""} onChange={handleChange} />
                <Input label="Number of days taken" type="number" name="numberOfDaysTaken" value={form.numberOfDaysTaken ?? ""} onChange={handleChange} />
              </div>
            </Section>

            <Section title="Blockers">
              <div className="flex justify-end">
                <button type="button" onClick={addBlocker} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  Add blocker
                </button>
              </div>
              {form.blockers.map((item, index) => (
                <Card key={`blocker-${index}`}>
                  <Input label="Date" type="date" value={item.date} onChange={(e) => updateBlocker(index, "date", e.target.value)} />
                  <TextArea label="Reason" value={item.reason} onChange={(e) => updateBlocker(index, "reason", e.target.value)} />
                  <button type="button" onClick={() => removeBlocker(index)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600">
                    Remove blocker
                  </button>
                </Card>
              ))}
            </Section>

            <Section title="Daily progress">
              <div className="flex justify-end">
                <button type="button" onClick={addProgress} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  New Progress
                </button>
              </div>
              {form.dailyProgress.map((item, index) => (
                <Card key={`progress-${index}`}>
                  <Input label="Date added" type="date" value={item.date} onChange={(e) => updateProgress(index, "date", e.target.value)} />
                  <TextArea label="Progress text" value={item.progress} onChange={(e) => updateProgress(index, "progress", e.target.value)} />
                  <button type="button" onClick={() => removeProgress(index)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600">
                    Remove progress
                  </button>
                </Card>
              ))}
            </Section>

            <Section title="Appreciation">
              <Input label="Who appreciated" name="appreciatedBy" value={form.appreciatedBy} onChange={handleChange} />
              <Input label="When" type="date" name="appreciationDate" value={form.appreciationDate} onChange={handleChange} />
              <TextArea label="Description" name="appreciationDescription" value={form.appreciationDescription} onChange={handleChange} />
              <UploadList
                label="Appreciation screenshots"
                items={form.appreciationScreenshots}
                onUpload={uploadAppreciationScreenshot}
                onRemove={removeAppreciationScreenshot}
              />
            </Section>

            <Section title="Additional description">
              <TextArea label="Any description we want to add" name="additionalNotes" value={form.additionalNotes} onChange={handleChange} />
            </Section>
          </div>

          <div className="mt-6 flex gap-3">
            <button type="button" onClick={handleSubmit} disabled={saving} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white">
              {saving ? "Saving..." : editingTaskId ? "Update task" : "Save task"}
            </button>
            <button type="button" onClick={resetForm} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">
              Clear
            </button>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-lg font-semibold">Tasks</h2>
            <p className="text-sm text-slate-500">Your saved work entries.</p>
          </div>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks" className="mb-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <div className="space-y-3">
            {loading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : filteredTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">No tasks yet.</div>
            ) : (
              filteredTasks.map((task) => (
                <article key={task._id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-medium">{task.taskName}</h3>
                      <p className="mt-1 text-sm text-slate-600">{task.jiraTicketUrl || "No JIRA link"}</p>
                      <div className="mt-2 text-xs text-slate-500">
                        {task.reposWorkedOn[0]?.repoName || "No repo"} • {formatDate(task.completedOn || task.updatedAt)}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => startEdit(task)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">Edit</button>
                      <button type="button" onClick={() => deleteTask(task._id)} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-600">Delete</button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function AuthScreen({
  loading,
  error,
  googleClientId,
  onCredential,
}: {
  loading: boolean;
  error: string;
  googleClientId: string;
  onCredential: (credential: string) => void;
}) {
  useEffect(() => {
    if (!googleClientId) {
      return;
    }

    let cancelled = false;
    const loadGoogleScript = async () => {
      if (!googleScriptPromise) {
        googleScriptPromise = new Promise((resolve, reject) => {
          const existingScript = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
          if (existingScript) {
            if (window.google) {
              resolve();
              return;
            }
            existingScript.addEventListener("load", () => resolve(), { once: true });
            existingScript.addEventListener("error", () => reject(new Error("Failed to load Google script")), { once: true });
            return;
          }

          const script = document.createElement("script");
          script.src = "https://accounts.google.com/gsi/client";
          script.async = true;
          script.defer = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Failed to load Google script"));
          document.body.appendChild(script);
        });
      }

      await googleScriptPromise;
      if (cancelled) return;

      const buttonContainer = document.getElementById("google-signin-button");
      if (!window.google || !buttonContainer) return;

      if (initializedGoogleClientId !== googleClientId) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: ({ credential }) => onCredential(credential),
        });
        initializedGoogleClientId = googleClientId;
      }

      buttonContainer.innerHTML = "";
      window.google.accounts.id.renderButton(buttonContainer, {
        theme: "outline",
        size: "large",
        width: 240,
      });
    };

    loadGoogleScript().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [googleClientId, onCredential]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-4 py-8">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">Work Log</h1>
        <p className="mt-2 text-sm text-slate-600">Sign in with Google and track only the fields you need.</p>
        <div className="mt-6">
          <div id="google-signin-button" />
          {loading ? <p className="mt-3 text-sm text-slate-500">Signing in...</p> : null}
          {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
        </div>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 p-3 space-y-3">{children}</div>;
}

function Alert({ children }: { children: ReactNode }) {
  return <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{children}</div>;
}

function Input({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm text-slate-700">
      <span className="mb-1 block">{label}</span>
      <input {...props} className="w-full rounded-xl border border-slate-300 px-3 py-2 outline-none" />
    </label>
  );
}

function TextArea({ label, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block text-sm text-slate-700">
      <span className="mb-1 block">{label}</span>
      <textarea {...props} rows={4} className="w-full rounded-xl border border-slate-300 px-3 py-2 outline-none" />
    </label>
  );
}

function UploadList({
  label,
  items,
  onUpload,
  onRemove,
}: {
  label: string;
  items: Attachment[];
  onUpload: (file: File) => void;
  onRemove: (publicId: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 p-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-xs">
          <input
            type="file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
              event.target.value = "";
            }}
          />
          Upload
        </label>
      </div>
      <div className="space-y-2">
        {items.length === 0 ? (
          <p className="text-xs text-slate-500">No files uploaded.</p>
        ) : (
          items.map((item) => (
            <div key={item.publicId || item.url} className="flex items-center justify-between gap-3 text-sm">
              <a href={item.url} target="_blank" rel="noreferrer" className="truncate text-slate-700 underline">
                {item.originalName || "Open file"}
              </a>
              <button type="button" onClick={() => onRemove(item.publicId)} className="rounded-lg border border-rose-200 px-2 py-1 text-xs text-rose-600">
                Remove
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function formatDate(value?: string) {
  if (!value) return "No date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default App;
