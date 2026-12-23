export const MAX_FILES = 5;
export const MAX_BYTES = 10 * 1024 * 1024;
/** Hard cap per request, across all submissions. */
export const MAX_FILES_PER_REQUEST = 25;

export const TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
export const ACCEPT = Object.keys(TYPES).map((e) => "." + e).join(",");

export const extensionOf = (name: string) => name.toLowerCase().split(".").pop() ?? "";

export function checkFileMeta(f: { name: string; size: number }): string | null {
  if (!TYPES[extensionOf(f.name)]) return `${f.name}: formato não permitido.`;
  if (f.size <= 0) return `${f.name}: arquivo vazio.`;
  if (f.size > MAX_BYTES) return `${f.name}: ultrapassa 10 MB.`;
  return null;
}

export function safeFileName(name: string): string {
  const clean = name.normalize("NFC").replace(/[^\p{L}\p{N}. _()-]/gu, "_").replace(/\s+/g, " ").trim();
  return clean.length > 150 ? clean.slice(-150) : clean || "arquivo";
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Checks the real content against the extension. Returns the MIME type, or null when they do not match. */
export function sniff(bytes: Uint8Array, name: string): string | null {
  const ext = extensionOf(name);
  if (bytes.length > MAX_BYTES || bytes.length < 8) return null;
  if (ext === "pdf") return startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) ? TYPES.pdf : null;
  if (ext === "png") return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? TYPES.png : null;
  if (ext === "jpg" || ext === "jpeg") return startsWith(bytes, [0xff, 0xd8, 0xff]) ? TYPES.jpg : null;
  if (ext === "webp") return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8) ? TYPES.webp : null;
  const folder = { docx: "word/", xlsx: "xl/", pptx: "ppt/" }[ext];
  if (folder && startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const text = Buffer.from(bytes).toString("latin1"); // ZIP entry names are stored uncompressed
    if (text.includes("vbaProject")) return null; // no macros
    return text.includes("[Content_Types].xml") && text.includes(folder) ? TYPES[ext] : null;
  }
  return null;
}
