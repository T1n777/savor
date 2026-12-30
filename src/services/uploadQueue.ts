import { openExpoFileChunkSource, type ChunkSource } from '@/lib/chunkReader';
import {
  getVideoQualityPref,
  kvStorage,
  PREF_KEYS,
  type SyncKeyValueStorage,
} from '@/lib/storage';
import { makeLocalId } from '@/types/domain';

export interface CompletedPartRecord {
  partNumber: number;
  etag: string;
}

export interface UploadJob {
  id: string;
  recipeId: string;
  localUri: string;
  thumbLocalUri: string | null;
  mediaType: 'image' | 'video';
  contentType: string;
  fileName: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  position: number;
  status: 'queued' | 'preparing' | 'uploading' | 'completed' | 'failed';
  progress: number; // 0..1
  error: string | null;
  // Resumable multipart state persisted after EVERY completed chunk
  mediaId: string | null;
  mode: 'single' | 'multipart' | null;
  uploadId: string | null;
  partSize: number;
  uploadUrl: string | null;
  thumbUploadUrl: string | null;
  partUrls: Array<{ partNumber: number; url: string }>;
  completedParts: CompletedPartRecord[];
  createdAt: string;
}

export interface EnqueueMediaInput {
  recipeId: string;
  localUri: string;
  mediaType: 'image' | 'video';
  contentType: string;
  fileName: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  position?: number;
}

export interface PreparedMediaResult {
  localUri: string;
  thumbLocalUri: string | null;
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
}

export interface StartUploadResponse {
  mediaId: string;
  objectKey: string;
  thumbKey: string | null;
  mode: 'single' | 'multipart';
  uploadId?: string | null;
  partSize: number;
  uploadUrl?: string | null;
  thumbUploadUrl?: string | null;
  partUrls?: Array<{ partNumber: number; url: string }>;
}

export interface UploadQueueDeps {
  storage: SyncKeyValueStorage;
  prepareMedia: (input: EnqueueMediaInput) => Promise<PreparedMediaResult>;
  openChunkSource: (uri: string) => Promise<ChunkSource>;
  startUpload: (payload: {
    recipeId: string;
    mediaType: 'image' | 'video';
    contentType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    durationSec: number | null;
    hasThumb: boolean;
    position: number;
  }) => Promise<StartUploadResponse>;
  completeUpload: (payload: {
    mediaId: string;
    action: 'complete' | 'abort';
    uploadId?: string | null;
    parts?: CompletedPartRecord[];
  }) => Promise<void>;
  fetchFn: typeof fetch;
  onJobCompleted?: (recipeId: string, mediaId: string) => void;
}

async function defaultPrepareMedia(input: EnqueueMediaInput): Promise<PreparedMediaResult> {
  const { File } = await import('expo-file-system');

  if (input.mediaType === 'image') {
    const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
    const maxEdge = 1600;
    const width = input.width ?? maxEdge;
    const height = input.height ?? maxEdge;
    const resizeTarget = width >= height ? { width: Math.min(width, maxEdge) } : { height: Math.min(height, maxEdge) };

    const mainRef = await ImageManipulator.manipulate(input.localUri).resize(resizeTarget).renderAsync();
    const mainSaved = await mainRef.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });

    const thumbRef = await ImageManipulator.manipulate(mainSaved.uri).resize({ width: 400 }).renderAsync();
    const thumbSaved = await thumbRef.saveAsync({ compress: 0.72, format: SaveFormat.JPEG });

    const mainFile = new File(mainSaved.uri);
    return {
      localUri: mainSaved.uri,
      thumbLocalUri: thumbSaved.uri,
      contentType: 'image/jpeg',
      sizeBytes: mainFile.size,
      width: mainSaved.width,
      height: mainSaved.height,
      durationSec: null,
    };
  }

  // Video: compress to 720p (~2 Mbps) unless the user selected Original Quality.
  let finalUri = input.localUri;
  const quality = getVideoQualityPref();
  if (quality === '720p') {
    try {
      const compressor = await import('react-native-compressor');
      finalUri = await compressor.Video.compress(input.localUri, {
        compressionMethod: 'manual',
        maxSize: 1280,
        bitrate: 2_000_000,
      });
    } catch {
      // Fallback to original file if compression fails on a device codec edge case.
      finalUri = input.localUri;
    }
  }

  let thumbUri: string | null = null;
  try {
    const thumbs = await import('expo-video-thumbnails');
    const generated = await thumbs.getThumbnailAsync(finalUri, { time: 500, quality: 0.7 });
    thumbUri = generated.uri;
  } catch {
    thumbUri = null;
  }

  const videoFile = new File(finalUri);
  return {
    localUri: finalUri,
    thumbLocalUri: thumbUri,
    contentType: input.contentType || 'video/mp4',
    sizeBytes: videoFile.size,
    width: input.width ?? null,
    height: input.height ?? null,
    durationSec: input.durationSec ?? null,
  };
}

async function defaultStartUpload(
  payload: Parameters<UploadQueueDeps['startUpload']>[0],
): Promise<StartUploadResponse> {
  const { supabase } = await import('@/lib/supabase');
  const { data, error } = await supabase.functions.invoke<StartUploadResponse>(
    'media-upload-start',
    { body: payload },
  );
  if (error || !data) {
    throw new Error(error?.message || 'Could not start media upload');
  }
  return data;
}

async function defaultCompleteUpload(
  payload: Parameters<UploadQueueDeps['completeUpload']>[0],
): Promise<void> {
  const { supabase } = await import('@/lib/supabase');
  const { error } = await supabase.functions.invoke('media-upload-complete', {
    body: payload,
  });
  if (error) {
    throw new Error(error.message || 'Could not complete media upload');
  }
}

export class UploadQueueManager {
  private jobs: UploadJob[] = [];
  private listeners = new Set<() => void>();
  private processing = false;
  private deps: UploadQueueDeps;

  constructor(deps: UploadQueueDeps) {
    this.deps = deps;
    this.jobs = this.load();
  }

  private load(): UploadJob[] {
    try {
      const raw = this.deps.storage.getItem(PREF_KEYS.uploadQueue);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as UploadJob[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    this.deps.storage.setItem(PREF_KEYS.uploadQueue, JSON.stringify(this.jobs));
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): UploadJob[] => {
    return this.jobs;
  };

  setOnJobCompleted(cb: (recipeId: string, mediaId: string) => void): void {
    this.deps.onJobCompleted = cb;
  }

  enqueue(input: EnqueueMediaInput): UploadJob {
    const job: UploadJob = {
      id: makeLocalId('upl'),
      recipeId: input.recipeId,
      localUri: input.localUri,
      thumbLocalUri: null,
      mediaType: input.mediaType,
      contentType: input.contentType,
      fileName: input.fileName,
      sizeBytes: 0,
      width: input.width ?? null,
      height: input.height ?? null,
      durationSec: input.durationSec ?? null,
      position: input.position ?? 0,
      status: 'queued',
      progress: 0,
      error: null,
      mediaId: null,
      mode: null,
      uploadId: null,
      partSize: 10 * 1024 * 1024,
      uploadUrl: null,
      thumbUploadUrl: null,
      partUrls: [],
      completedParts: [],
      createdAt: new Date().toISOString(),
    };
    this.jobs = [...this.jobs, job];
    this.persist();
    void this.resumePendingUploads();
    return job;
  }

  retryJob(jobId: string): void {
    this.jobs = this.jobs.map((j) =>
      j.id === jobId ? { ...j, status: 'queued', error: null } : j,
    );
    this.persist();
    void this.resumePendingUploads();
  }

  clearCompleted(): void {
    this.jobs = this.jobs.filter((j) => j.status !== 'completed');
    this.persist();
  }

  async resumePendingUploads(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    try {
      while (true) {
        const nextJob = this.jobs.find(
          (j) => j.status === 'queued' || j.status === 'preparing' || j.status === 'uploading',
        );
        if (!nextJob) break;
        await this.runJob(nextJob.id);
      }
    } finally {
      this.processing = false;
    }
  }

  private updateJob(jobId: string, patch: Partial<UploadJob>): UploadJob {
    let updated: UploadJob | undefined;
    this.jobs = this.jobs.map((j) => {
      if (j.id !== jobId) return j;
      updated = { ...j, ...patch };
      return updated;
    });
    this.persist();
    if (!updated) throw new Error(`Upload job not found: ${jobId}`);
    return updated;
  }

  private async runJob(jobId: string): Promise<void> {
    let job = this.jobs.find((j) => j.id === jobId);
    if (!job) return;

    let source: ChunkSource | null = null;
    try {
      // 1. Prepare / compress only if not already started (preserves prepared URI across resumes).
      if (!job.mediaId) {
        job = this.updateJob(jobId, { status: 'preparing', error: null });
        const prepared = await this.deps.prepareMedia({
          recipeId: job.recipeId,
          localUri: job.localUri,
          mediaType: job.mediaType,
          contentType: job.contentType,
          fileName: job.fileName,
          width: job.width,
          height: job.height,
          durationSec: job.durationSec,
          position: job.position,
        });

        job = this.updateJob(jobId, {
          localUri: prepared.localUri,
          thumbLocalUri: prepared.thumbLocalUri,
          contentType: prepared.contentType,
          sizeBytes: prepared.sizeBytes,
          width: prepared.width,
          height: prepared.height,
          durationSec: prepared.durationSec,
        });

        const started = await this.deps.startUpload({
          recipeId: job.recipeId,
          mediaType: job.mediaType,
          contentType: job.contentType,
          sizeBytes: job.sizeBytes,
          width: job.width,
          height: job.height,
          durationSec: job.durationSec,
          hasThumb: Boolean(job.thumbLocalUri),
          position: job.position,
        });

        job = this.updateJob(jobId, {
          mediaId: started.mediaId,
          mode: started.mode,
          uploadId: started.uploadId ?? null,
          partSize: started.partSize,
          uploadUrl: started.uploadUrl ?? null,
          thumbUploadUrl: started.thumbUploadUrl ?? null,
          partUrls: started.partUrls ?? [],
          status: 'uploading',
        });
      } else {
        job = this.updateJob(jobId, { status: 'uploading', error: null });
      }

      // 2. Upload thumbnail if present and URL available.
      if (job.thumbLocalUri && job.thumbUploadUrl) {
        const thumbSrc = await this.deps.openChunkSource(job.thumbLocalUri);
        try {
          const thumbBytes = await thumbSrc.readChunk(0, thumbSrc.size);
          await this.deps.fetchFn(job.thumbUploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'image/jpeg' },
            body: thumbBytes.slice(),
          });
        } finally {
          thumbSrc.close?.();
        }
        job = this.updateJob(jobId, { thumbUploadUrl: null });
      }

      // 3. Upload main file (single PUT or resumable chunked multipart).
      source = await this.deps.openChunkSource(job.localUri);

      if (job.mode === 'single' && job.uploadUrl) {
        const data = await source.readChunk(0, source.size);
        const res = await this.deps.fetchFn(job.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': job.contentType },
          body: data.slice(),
        });
        if (!res.ok) {
          throw new Error(`Upload failed (${res.status})`);
        }
        await this.deps.completeUpload({
          mediaId: job.mediaId!,
          action: 'complete',
        });
      } else {
        const doneNumbers = new Set(job.completedParts.map((p) => p.partNumber));
        const totalParts = job.partUrls.length;
        const completed = [...job.completedParts];

        for (const part of job.partUrls) {
          if (doneNumbers.has(part.partNumber)) {
            continue; // Already uploaded in an earlier attempt!
          }
          const offset = (part.partNumber - 1) * job.partSize;
          const length = Math.min(job.partSize, Math.max(0, source.size - offset));
          const chunk = await source.readChunk(offset, length);

          const res = await this.deps.fetchFn(part.url, {
            method: 'PUT',
            body: chunk.slice(),
          });
          if (!res.ok) {
            throw new Error(`Part ${part.partNumber} failed (${res.status})`);
          }
          const etag =
            res.headers.get('etag') ??
            res.headers.get('ETag') ??
            `"part-${part.partNumber}"`;

          completed.push({ partNumber: part.partNumber, etag });
          doneNumbers.add(part.partNumber);
          job = this.updateJob(jobId, {
            completedParts: [...completed],
            progress: Math.min(0.99, completed.length / Math.max(1, totalParts)),
          });
        }

        await this.deps.completeUpload({
          mediaId: job.mediaId!,
          action: 'complete',
          uploadId: job.uploadId,
          parts: completed,
        });
      }

      this.updateJob(jobId, {
        status: 'completed',
        progress: 1,
        error: null,
      });
      this.deps.onJobCompleted?.(job.recipeId, job.mediaId!);
    } catch (err) {
      this.updateJob(jobId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Upload interrupted',
      });
    } finally {
      source?.close?.();
    }
  }
}

export const uploadQueue = new UploadQueueManager({
  storage: kvStorage,
  prepareMedia: defaultPrepareMedia,
  openChunkSource: openExpoFileChunkSource,
  startUpload: defaultStartUpload,
  completeUpload: defaultCompleteUpload,
  fetchFn: fetch,
});
