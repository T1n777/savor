import { describe, expect, it } from 'vitest';
import { createMemoryChunkSource } from '@/lib/chunkReader';
import { createMemoryStorage } from '@/lib/storage';
import {
  UploadQueueManager,
  type CompletedPartRecord,
} from '@/services/uploadQueue';

describe('UploadQueueManager resumable multipart upload', () => {
  it('persists completed parts and resumes ONLY missing chunks after a mid-video failure', async () => {
    const storage = createMemoryStorage();
    const partSize = 4;
    const videoBytes = new Uint8Array([
      1, 2, 3, 4,
      5, 6, 7, 8,
      9, 10, 11, 12,
      13, 14, 15, 16,
      17, 18,
    ]); // 18 bytes -> 5 parts

    const uploadedParts: number[] = [];
    let shouldFailPart3 = true;
    let completedPayload: { uploadId?: string | null; parts?: CompletedPartRecord[] } | null = null;
    let startCalls = 0;

    const queue = new UploadQueueManager({
      storage,
      prepareMedia: async (input) => ({
        localUri: input.localUri,
        thumbLocalUri: null,
        contentType: 'video/mp4',
        sizeBytes: videoBytes.byteLength,
        width: 1280,
        height: 720,
        durationSec: 600,
      }),
      openChunkSource: async () => createMemoryChunkSource(videoBytes),
      startUpload: async () => {
        startCalls += 1;
        return {
          mediaId: 'media-1',
          objectKey: 'recipes/r1/media-1/main.mp4',
          thumbKey: null,
          mode: 'multipart',
          uploadId: 'upload-abc',
          partSize,
          partUrls: [1, 2, 3, 4, 5].map((n) => ({
            partNumber: n,
            url: `https://r2.test/part/${n}`,
          })),
        };
      },
      completeUpload: async (payload) => {
        completedPayload = payload;
      },
      fetchFn: async (input) => {
        const url = String(input);
        const partNumber = Number(url.split('/').pop());
        uploadedParts.push(partNumber);

        if (partNumber === 3 && shouldFailPart3) {
          shouldFailPart3 = false;
          return new Response('Network drop', { status: 503 });
        }

        return new Response('', {
          status: 200,
          headers: { etag: `"etag-${partNumber}"` },
        });
      },
    });

    const job = queue.enqueue({
      recipeId: 'r1',
      localUri: 'file:///video.mp4',
      mediaType: 'video',
      contentType: 'video/mp4',
      fileName: 'sambar.mp4',
    });

    // Wait for first attempt to process and fail on part 3
    await queue.resumePendingUploads();
    await new Promise((r) => setTimeout(r, 20));

    const afterFailure = queue.getSnapshot().find((j) => j.id === job.id)!;
    expect(afterFailure.status).toBe('failed');
    expect(afterFailure.completedParts.map((p) => p.partNumber)).toEqual([1, 2]);
    expect(uploadedParts).toEqual([1, 2, 3]);

    // Simulate app restart by instantiating a brand new manager reading the SAME storage
    uploadedParts.length = 0;
    const restartedQueue = new UploadQueueManager({
      storage,
      prepareMedia: async () => {
        throw new Error('Should NOT re-compress on resume');
      },
      openChunkSource: async () => createMemoryChunkSource(videoBytes),
      startUpload: async () => {
        throw new Error('Should NOT call startUpload again on resume');
      },
      completeUpload: async (payload) => {
        completedPayload = payload;
      },
      fetchFn: async (input) => {
        const partNumber = Number(String(input).split('/').pop());
        uploadedParts.push(partNumber);
        return new Response('', {
          status: 200,
          headers: { etag: `"etag-${partNumber}"` },
        });
      },
    });

    restartedQueue.retryJob(job.id);
    await new Promise((r) => setTimeout(r, 30));

    const finished = restartedQueue.getSnapshot().find((j) => j.id === job.id)!;
    expect(finished.status).toBe('completed');
    expect(finished.progress).toBe(1);
    expect(startCalls).toBe(1);
    // ONLY parts 3, 4, 5 were uploaded after restart — parts 1 and 2 were skipped!
    expect(uploadedParts).toEqual([3, 4, 5]);
    expect(completedPayload).toEqual({
      mediaId: 'media-1',
      action: 'complete',
      uploadId: 'upload-abc',
      parts: [1, 2, 3, 4, 5].map((n) => ({
        partNumber: n,
        etag: `"etag-${n}"`,
      })),
    });
  });
});
