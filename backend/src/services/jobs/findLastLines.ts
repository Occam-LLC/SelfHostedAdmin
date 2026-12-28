import { open } from "node:fs/promises";

const CHUNK_BYTES = 256 * 1024;
const NEWLINE = 10;

/** Returns the position in each page, oldest first, from which `pages` hold their last `count` lines. */
export async function findLastLines(pages: string[], count: number) {
  const positions = new Map<string, number>();
  // the last line ends with a line break too
  let missing = count + 1;
  for (const path of [...pages].reverse()) {
    const handle = await open(path);
    try {
      let position = (await handle.stat()).size;
      while (position > 0 && missing > 0) {
        const length = Math.min(CHUNK_BYTES, position);
        const { buffer } = await handle.read(Buffer.alloc(length), 0, length, position - length);
        let at = buffer.lastIndexOf(NEWLINE);
        while (at >= 0 && --missing > 0) at = at > 0 ? buffer.lastIndexOf(NEWLINE, at - 1) : -1;
        // stop after the line break that ends the line before
        position = missing > 0 ? position - length : position - length + at + 1;
      }
      positions.set(path, position);
    } finally {
      await handle.close();
    }
  }
  return positions;
}
