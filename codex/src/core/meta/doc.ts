/** Cheap document introspection with no parser dependency. */
export interface DocMeta { snippet?: string; pages?: number }

/**
 * Plain-text files yield a whitespace-collapsed excerpt. PDFs yield an approximate page count
 * from the page-tree `/Count` entries (max wins) or, failing that, `/Type /Page` objects; PDFs
 * using compressed object streams may report nothing. Never throws.
 */
export async function readDocMeta(file: File): Promise<DocMeta> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'txt' || ext === 'md' || ext === 'csv') return { snippet: (await file.slice(0, 2048).text()).replace(/\s+/g, ' ').trim().slice(0, 160) };
    if (ext === 'pdf') {
      const s = new TextDecoder('latin1').decode(await file.slice(0, 8 * 1024 * 1024).arrayBuffer());
      const counts = [...s.matchAll(/\/Count\s+(\d+)/g)].map(m => Number(m[1]));
      const pages = counts.length ? Math.max(...counts) : s.match(/\/Type\s*\/Page(?![s\w])/g)?.length;
      return pages ? { pages } : {};
    }
  } catch { /* unreadable: no metadata */ }
  return {};
}
