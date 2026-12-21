import {gzipSync} from 'node:zlib';

export const PAGE_BUDGET = {htmlBytes: 1536 * 1024, gzipBytes: 450 * 1024} as const;

/** Measure the complete portable document, including poster and embedded data. */
export function pageSize(html: string) {
  const bytes = Buffer.byteLength(html);
  const gzipBytes = gzipSync(html).byteLength;
  if (bytes > PAGE_BUDGET.htmlBytes || gzipBytes > PAGE_BUDGET.gzipBytes)
    throw new Error(`the page is over its size budget, ${bytes} raw bytes (limit ${PAGE_BUDGET.htmlBytes}) and ${gzipBytes} gzip bytes (limit ${PAGE_BUDGET.gzipBytes}); reduce the scenarios or split the explanation`);
  return {bytes, gzipBytes};
}

/**
 * A shared-runtime page's first visit: the page and its runtime together, which must keep the
 * budget a portable page keeps. Returns the runtime's own sizes and the combined ones.
 */
export function firstVisitSize(html: string, runtime: {bytes: number; gzipBytes: number}) {
  const page = {bytes: Buffer.byteLength(html), gzipBytes: gzipSync(html).byteLength};
  const firstVisit = {bytes: page.bytes + runtime.bytes, gzipBytes: page.gzipBytes + runtime.gzipBytes};
  if (firstVisit.bytes > PAGE_BUDGET.htmlBytes || firstVisit.gzipBytes > PAGE_BUDGET.gzipBytes)
    throw new Error(`the page and its shared runtime are over the page size budget, ${firstVisit.bytes} raw bytes (limit ${PAGE_BUDGET.htmlBytes}) and ${firstVisit.gzipBytes} gzip bytes (limit ${PAGE_BUDGET.gzipBytes}); reduce the scenarios or split the explanation`);
  return {bytes: runtime.bytes, gzipBytes: runtime.gzipBytes, firstVisit};
}
