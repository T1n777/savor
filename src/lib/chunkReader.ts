/**
 * Streaming chunk reader for arbitrarily large local files (e.g. 1 GB+ videos).
 * Uses Expo SDK 58 File/FileHandle random-access reads so only one 10 MB chunk
 * resides in RAM at a time. Accepts an injectable ChunkSource for Node unit tests.
 */
export interface ChunkSource {
  size: number;
  readChunk: (offset: number, length: number) => Promise<Uint8Array>;
  close?: () => void;
}

export async function openExpoFileChunkSource(uri: string): Promise<ChunkSource> {
  const { File, FileMode } = await import('expo-file-system');
  const file = new File(uri);
  const handle = file.open(FileMode.ReadOnly);
  const totalSize = handle.size ?? file.size;

  return {
    size: totalSize,
    readChunk: async (offset: number, length: number) => {
      handle.offset = offset;
      return await handle.readBytes(length);
    },
    close: () => {
      handle.close();
    },
  };
}

export function createMemoryChunkSource(data: Uint8Array): ChunkSource {
  return {
    size: data.byteLength,
    readChunk: async (offset: number, length: number) => {
      const end = Math.min(offset + length, data.byteLength);
      return data.slice(offset, end);
    },
  };
}
