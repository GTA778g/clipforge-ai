export type Platform = "youtube" | "instagram" | "facebook" | "whatsapp";

export const PLATFORMS: Platform[] = ["youtube", "instagram", "facebook", "whatsapp"];

export const PLATFORM_LABEL: Record<Platform, string> = {
  youtube: "YouTube Shorts",
  instagram: "Instagram Reels",
  facebook: "Facebook Reels",
  whatsapp: "WhatsApp",
};

export type SourceStatus =
  | "queued"
  | "downloading"
  | "probing"
  | "transcribing"
  | "analyzing"
  | "rendering"
  | "done"
  | "error";

export type ReframeMode = "blur" | "center" | "face";

export type Word = { start: number; end: number; text: string };

export type Segment = {
  start: number;
  end: number;
  text: string;
  words?: Word[];
};

export type Transcript = {
  text: string;
  language?: string;
  segments: Segment[];
  words: Word[];
  provider?: string;
};

export type Source = {
  id: string;
  kind: "url" | "upload";
  url?: string;
  filePath?: string;
  title: string;
  durationSec: number;
  width?: number;
  height?: number;
  status: SourceStatus;
  progress: number;
  stage: string;
  error?: string;
  transcript?: Transcript;
  clipIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type Clip = {
  id: string;
  sourceId: string;
  start: number;
  end: number;
  duration: number;
  score: number;
  hook: string;
  reason: string;
  title: string;
  description: string;
  hashtags: string[];
  reframe: ReframeMode;
  status: "pending" | "rendering" | "ready" | "error";
  error?: string;
  filePath?: string;
  thumbPath?: string;
  captionFont?: string;
  words: Word[];
  createdAt: string;
  updatedAt: string;
};

export type Account = {
  id: string;
  platform: Platform;
  externalId: string;
  name: string;
  avatar?: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  meta?: Record<string, string>;
  createdAt: string;
};

export type PostStatus = "scheduled" | "uploading" | "published" | "error";

export type Post = {
  id: string;
  clipId: string;
  platform: Platform;
  accountId: string;
  status: PostStatus;
  scheduledAt?: string;
  externalId?: string;
  externalUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
};

export type Settings = {
  clipMinSeconds: number;
  clipMaxSeconds: number;
  maxClipsPerVideo: number;
  reframe: ReframeMode;
  burnCaptions: boolean;
  captionHighlight: string;
  captionFontSize: number;
  autoPublish: Partial<Record<Platform, boolean>>;
  privacy: "public" | "unlisted" | "private";
  addHashtags: boolean;
  cta: string;
};

export type Db = {
  sources: Source[];
  clips: Clip[];
  accounts: Account[];
  posts: Post[];
  settings: Settings;
};
