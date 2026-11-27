import type { AF3Artifact } from '../types/af3';

export const MAX_IMPORTED_FILES = 2000;
export function artifactKind(path: string): AF3Artifact['kind'] {
  if (/template/i.test(path) && /\.(?:cif|mmcif)$/i.test(path)) return 'template';
  if (/\.(?:cif|mmcif)$/i.test(path)) return 'structure';
  if (/summary_confidences?/i.test(path)) return 'summary';
  if (/(?:confidences?|full_data).*\.json$/i.test(path)) return 'confidence';
  if (/ranking.*\.csv$/i.test(path)) return 'ranking';
  if (/distogram.*\.npz$/i.test(path)) return 'distogram';
  if (/embedding.*\.npz$/i.test(path)) return 'embeddings';
  if (/\.(?:a3m|fasta|fa|sto)$/i.test(path)) return 'msa';
  if (/terms.*\.md$/i.test(path)) return 'terms';
  if (/\.(?:json)$/i.test(path)) return 'input';
  return 'other';
}

export function base64Bytes(bytes: Uint8Array) {
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 24576) parts.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24576))));
  return parts.join('');
}

export function rankingRows(entries: Array<{ path: string; text: string; originalPath?: string }>) {
  return entries.filter(entry => /\.csv$/i.test(entry.path)).flatMap(entry => {
    const lines = entry.text.trim().split(/\r?\n/).map(line => line.split(',').map(value => value.trim().replace(/^"|"$/g, '')));
    const header = lines.shift() ?? [];
    const seedIndex = header.indexOf('seed'), sampleIndex = header.indexOf('sample'), rankIndex = header.indexOf('ranking_score');
    if (seedIndex < 0 || sampleIndex < 0 || rankIndex < 0) return [];
    return lines.flatMap((row, index) => /^\d+$/.test(row[seedIndex] ?? '') && /^\d+$/.test(row[sampleIndex] ?? '') && row[rankIndex]?.length && Number.isFinite(Number(row[rankIndex]))
      ? [{ seed: row[seedIndex], sample: Number(row[sampleIndex]), score: Number(row[rankIndex]), path: entry.path, source: `${entry.originalPath ?? entry.path} · row ${index + 2}` }] : []);
  });
}

export function validArtifacts(value: unknown): boolean {
  if (value === undefined) return true;
  return Array.isArray(value) && value.length <= MAX_IMPORTED_FILES && value.every(item => item && typeof item === 'object'
    && typeof item.path === 'string' && item.path.length <= 1024 && Number.isSafeInteger(item.bytes) && item.bytes >= 0
    && ['structure','summary','confidence','input','ranking','msa','template','distogram','embeddings','terms','other'].includes(item.kind)
    && ['used','retained','unavailable'].includes(item.status) && typeof item.note === 'string' && item.note.length <= 500
    && (item.content === undefined ? item.encoding === undefined : typeof item.content === 'string' && item.content.length <= 360 * 1024 * 1024 && ['utf8','base64'].includes(item.encoding))
    && (item.status !== 'unavailable' || item.content === undefined));
}
