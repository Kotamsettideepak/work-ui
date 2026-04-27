export type Attachment = {
  publicId: string;
  url: string;
  originalName: string;
  uploadedAt: string;
};

export type DescriptionVersion = {
  versionTitle: string;
  changedOn: string;
  description: string;
};

export type DiscussionItem = {
  discussedWith: string;
  discussion: string;
  screenshots: Attachment[];
};

export type RepoItem = {
  repoName: string;
  purpose: string;
};

export type BlockerItem = {
  date: string;
  reason: string;
};

export type ProgressItem = {
  date: string;
  progress: string;
};

export type User = {
  id: string;
  googleId: string;
  name: string;
  email: string;
  avatarUrl: string;
  role: string;
  team: string;
  createdAt: string;
  updatedAt: string;
};

export type Task = {
  _id: string;
  taskName: string;
  detailedDescriptionVersions: DescriptionVersion[];
  jiraTicketUrl: string;
  discussions: DiscussionItem[];
  reposWorkedOn: RepoItem[];
  givenDate: string;
  startedDate: string;
  expectedDeadline: string;
  completedOn: string;
  prReviewDate: string;
  productionDate: string;
  numberOfDaysNeeded: number | null;
  numberOfDaysTaken: number | null;
  blockers: BlockerItem[];
  dailyProgress: ProgressItem[];
  appreciatedBy: string;
  appreciationDate: string;
  appreciationDescription: string;
  appreciationScreenshots: Attachment[];
  additionalNotes: string;
  createdAt: string;
  updatedAt: string;
};

export type TaskPayload = Omit<Task, "_id" | "createdAt" | "updatedAt">;
