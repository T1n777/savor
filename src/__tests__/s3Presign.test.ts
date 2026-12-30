import { describe, expect, it } from 'vitest';
import {
  buildPresignedS3Url,
  formatAmzDate,
} from '../../supabase/functions/_shared/s3';

const TEST_CFG = {
  endpoint: 'https://tinapple-server.tail3dee69.ts.net:10000',
  region: 'garage',
  accessKeyId: 'unit-test-access-id',
  secretAccessKey: 'unit-test-placeholder-not-a-real-key',
  bucket: 'family-recipes-media',
};

describe('Self-hosted Garage S3 SigV4 presigner', () => {
  it('formats AWS SigV4 timestamps cleanly', () => {
    const fixed = new Date('2026-12-30T05:15:30.456Z');
    expect(formatAmzDate(fixed)).toEqual({
      amzDate: '20261230T051530Z',
      dateStamp: '20261230',
    });
  });

  it('signs non-default HTTPS Funnel port (:10000) and garage region deterministically', async () => {
    const now = new Date('2026-12-30T05:15:30.000Z');
    const urlA = await buildPresignedS3Url({
      config: TEST_CFG,
      method: 'GET',
      key: 'recipes/abc/media-1/main.mp4',
      expiresSec: 3600,
      now,
    });
    const urlB = await buildPresignedS3Url({
      config: TEST_CFG,
      method: 'GET',
      key: 'recipes/abc/media-1/main.mp4',
      expiresSec: 3600,
      now,
    });

    expect(urlA).toBe(urlB);
    const parsed = new URL(urlA);
    expect(parsed.origin).toBe('https://tinapple-server.tail3dee69.ts.net:10000');
    expect(parsed.host).toBe('tinapple-server.tail3dee69.ts.net:10000');
    expect(parsed.pathname).toBe('/family-recipes-media/recipes/abc/media-1/main.mp4');
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Credential')).toBe(
      'unit-test-access-id/20261230/garage/s3/aws4_request',
    );
    expect(parsed.searchParams.get('X-Amz-Date')).toBe('20261230T051530Z');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('3600');
    expect(parsed.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('signs multipart upload partNumber & uploadId and changes signature per part', async () => {
    const now = new Date('2026-12-30T05:15:30.000Z');
    const part1 = await buildPresignedS3Url({
      config: TEST_CFG,
      method: 'PUT',
      key: 'recipes/r1/m1/main.mp4',
      expiresSec: 21600,
      queryParams: { partNumber: '1', uploadId: 'up-xyz' },
      now,
    });
    const part2 = await buildPresignedS3Url({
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
    // AWS SigV4 requires strict ASCII byte sorting: 'X-Amz-*' (0x58) before 'partNumber' (0x70)
    expect(part1.indexOf('X-Amz-Algorithm=')).toBeLessThan(part1.indexOf('partNumber=1'));
  });
});
