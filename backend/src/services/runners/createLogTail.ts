import { FileHandle, open } from "node:fs/promises";
import { StringDecoder } from "node:string_decoder";

/** Bytes read from a log page, with the page's file name and where in the page they belong. */
export type LogBytesHandler = (path: string, position: number, bytes: Buffer) => Promise<void>;

interface Page {
  handle: FileHandle;
  decoder: StringDecoder;
  position: number;
}

/**
 * Follows a job log that is split into pages, listed oldest first by `findPages`.
 * The runner deletes a page once it is uploaded, so each handle stays open to read its last lines.
 * `positions` holds where to start in the pages that are not wanted whole.
 */
export function createLogTail(
  findPages: () => Promise<string[]>,
  { onBytes, positions }: { onBytes?: LogBytesHandler; positions?: Map<string, number> } = {},
) {
  const pages = new Map<string, Page>();

  return {
    /** Returns the text appended since the previous call. */
    async read() {
      for (const path of await findPages()) {
        if (!pages.has(path)) {
          const handle = await open(path).catch((error: NodeJS.ErrnoException) => {
            // the runner has just deleted it
            if (error.code !== "ENOENT") throw error;
          });
          const position = positions?.get(path) ?? 0;
          if (handle) pages.set(path, { handle, decoder: new StringDecoder(), position });
        }
      }
      let text = "";
      for (const [path, page] of pages) {
        const { size } = await page.handle.stat();
        if (size <= page.position) continue;
        const buffer = Buffer.alloc(size - page.position);
        const { bytesRead } = await page.handle.read(buffer, 0, buffer.length, page.position);
        const bytes = buffer.subarray(0, bytesRead);
        await onBytes?.(path, page.position, bytes);
        page.position += bytesRead;
        text += page.decoder.write(bytes);
      }
      return text;
    },
    /** The newest page that has been read. */
    lastPage: () => [...pages.keys()].at(-1),
    /** Whether the runner has deleted every page, which it does when the job ends. */
    async isOver() {
      return pages.size > 0 && (await findPages()).length === 0;
    },
    async close() {
      await Promise.all([...pages.values()].map((page) => page.handle.close()));
      pages.clear();
    },
  };
}
