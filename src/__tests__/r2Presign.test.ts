import { describe, expect, it } from 'vitest';
import {
  buildPresignedR2Url,
  formatAmzDate,
} from '../../supabase/functions/_shared/r2';

const TEST_CFG = {
  accountId: '0123456789abcdef',
  accessKeyId: 'AKIAEXAMPLEKEY123',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
  bucket: 'family-recipes-media',
};

describe('Cloudflare R2 SigV4 presigner', () => {
  it('formats AWS SigV4 timestamps cleanly', () => {
    const fixed = new Date('2026-12-30T05:15:30.456Z');
    expect(formatAmzDate(fixed)).toEqual({
      amzDate: '20261230T051530Z',
      dateStamp: '20261230',
    });
  });

  it('produces deterministic SigV4 presigned GET URLs with sorted query params', async () => {
    const now = new Date('2026-12-30T05:15:30.000Z');
    const urlA = await buildPresignedR2Url({
      config: TEST_CFG,
      method: 'GET',
      key: 'recipes/abc/media-1/main.mp4',
      expiresSec: 3600,
      now,
    });
    const urlB = await buildPresignedR2Url({
      config: TEST_CFG,
      method: 'GET',
      key: 'recipes/abc/media-1/main.mp4',
      expiresSec: 3600,
      now,
    });

    expect(urlA).toBe(urlB);
    const parsed = new URL(urlA);
    expect(parsed.origin).toBe('https://0123456789abcdef.r2.cloudflarestorage.com');
    expect(parsed.pathname).toBe('/family-recipes-media/recipes/abc/media-1/main.mp4');
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Credential')).toBe(
      'AKIAEXAMPLEKEY123/20261230/auto/s3/aws4_request',
    );
    expect(parsed.searchParams.get('X-Amz-Date')).toBe('20261230T051530Z');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('3600');
    expect(parsed.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('signs multipart upload partNumber & uploadId and changes signature per part', async () => {
    const now = new Date('2026-12-30T05:15:30.000Z');
    const part1 = await buildPresignedR2Url({
      config: TEST_CFG,
      method: 'PUT',
      key: 'recipes/r1/m1/main.mp4',
      expiresSec: 21600,
      queryParams: { partNumber: '1', uploadId: 'up-xyz' },
      now,
    });
    const part2 = await buildPresignedR2Url({
      config: TEST_CFG,
      method: 'PUT',
      key: 'recipes/r1/m1/main.mp4',
      expiresSec: 21600,
      queryParams: { partNumber: '2', uploadId: 'up-xyz' },
      now,
    });

    const sig1 = new URL(part1).searchParams.get('X-Amz-Signature');
    const sig2 = new URL(part2).searchParams.get('X-Amz-Signature');
    expect(sig1).not.toBe(sig2);
    expect(part1).toContain('partNumber=1');
    expect(part1).toContain('uploadId=up-xyz');
  });
});
