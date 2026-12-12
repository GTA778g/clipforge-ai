import { mutateDb, readDb } from "./db";
import { enqueue } from "./jobs";
import { composeCaption } from "./metadata";
import { publishClip } from "./platforms";
import { newId } from "./utils";
import type { Platform, Post } from "./types";

export async function createPost(clipId: string, platform: Platform, scheduledAt?: string): Promise<Post> {
  const db = await readDb();
  const account = db.accounts.find((a) => a.platform === platform);
  if (!account) throw new Error(`Connect a ${platform} account first`);

  const post: Post = {
    id: newId("post"),
    clipId,
    platform,
    accountId: account.id,
    status: scheduledAt ? "scheduled" : "uploading",
    scheduledAt,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await mutateDb((d) => {
    d.posts.push(post);
  });
  return post;
}

export async function createAndRunPost(clipId: string, platform: Platform, scheduledAt?: string): Promise<Post> {
  const post = await createPost(clipId, platform, scheduledAt);
  if (!scheduledAt) enqueue(`publish:${post.id}`, () => publishPost(post.id));
  return post;
}

export async function publishPost(postId: string): Promise<void> {
  const db = await readDb();
  const post = db.posts.find((p) => p.id === postId);
  if (!post) return;
  const clip = db.clips.find((c) => c.id === post.clipId);
  const account = db.accounts.find((a) => a.id === post.accountId);
  if (!clip) throw new Error("Clip no longer exists");
  if (!account) throw new Error("Account disconnected");

  await mutateDb((d) => {
    const p = d.posts.find((x) => x.id === postId);
    if (p) {
      p.status = "uploading";
      p.error = undefined;
      p.updatedAt = new Date().toISOString();
    }
  });

  try {
    if (!clip.filePath) throw new Error("Clip has not been rendered yet");
    const caption = composeCaption(clip, db.settings.cta, db.settings.addHashtags);
    const result = await publishClip({
      platform: post.platform,
      account,
      filePath: clip.filePath,
      clipId: clip.id,
      title: clip.title,
      caption,
      hashtags: clip.hashtags,
      privacy: db.settings.privacy,
    });

    await mutateDb((d) => {
      const p = d.posts.find((x) => x.id === postId);
      if (!p) return;
      p.status = "published";
      p.externalId = result.externalId;
      p.externalUrl = result.externalUrl;
      p.updatedAt = new Date().toISOString();
    });
  } catch (err) {
    await mutateDb((d) => {
      const p = d.posts.find((x) => x.id === postId);
      if (!p) return;
      p.status = "error";
      p.error = (err as Error).message.slice(0, 1000);
      p.updatedAt = new Date().toISOString();
    });
    throw err;
  }
}

export async function runDuePosts(): Promise<void> {
  const db = await readDb();
  const now = Date.now();
  const due = db.posts.filter(
    (p) => p.status === "scheduled" && p.scheduledAt && Date.parse(p.scheduledAt) <= now,
  );
  for (const post of due) {
    enqueue(`publish:${post.id}`, () => publishPost(post.id));
  }
}
