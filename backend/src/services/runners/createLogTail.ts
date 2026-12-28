import { FileHandle, open } from "node:fs/promises";
import { StringDecoder } from "node:string_decoder";
import { findLogPages } from "../../repositories/runnerFiles";

interface Page {
  handle: FileHandle;
  decoder: StringDecoder;
  position: number;
}

/**
 * Follows the live log of one job.
 * The runner deletes a page once it is uploaded, so each handle stays open to read its last lines.
 */
export function createLogTail(directory: string, jobRecordId: string) {
  const pages = new Map<string, Page>();

  return {
    /** Returns the text appended since the previous call. */
    async read() {
      for (const path of await findLogPages(directory, jobRecordId)) {
        if (!pages.has(path)) {
          const page = { handle: await open(path), decoder: new StringDecoder(), position: 0 };
          pages.set(path, page);
        }
      }
      let text = "";
      for (const page of pages.values()) {
        const { size } = await page.handle.stat();
        if (size <= page.position) continue;
        const buffer = Buffer.alloc(size - page.position);
        const { bytesRead } = await page.handle.read(buffer, 0, buffer.length, page.position);
        page.position += bytesRead;
        text += page.decoder.write(buffer.subarray(0, bytesRead));
      }
      return text;
    },
    async close() {
      await Promise.all([...pages.values()].map((page) => page.handle.close()));
      pages.clear();
    },
  };
}
