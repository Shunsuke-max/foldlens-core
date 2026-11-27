import { canonicalSampleNames } from './sampleIdentity';
import { sha256 } from '@noble/hashes/sha2.js';
import type { AF3Result } from '../types/af3';

/** Canonical, content-based identity. Stream large strings to avoid copying CIFs. */
export function resultFingerprint(result: AF3Result, canonicalNames = true): string {
  if (canonicalNames) result = canonicalSampleNames(result);
  const digest = sha256.create();
  const encoder = new TextEncoder();
  let pending = '';
  const flush = () => { if (pending) digest.update(encoder.encode(pending)); pending = ''; };
  const write = (text: string) => {
    if (text.length < 65536) { pending += text; if (pending.length >= 65536) flush(); return; }
    flush();
    for (let offset = 0; offset < text.length;) {
      let end = Math.min(offset + 65536, text.length);
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end -= 1;
      digest.update(encoder.encode(text.slice(offset, end)));
      offset = end;
    }
  };
  const visit = (value: unknown): void => {
    if (typeof value === 'string') { write(`s${value.length}:`); write(value); }
    else if (Array.isArray(value)) { write('['); value.forEach(visit); write(']'); }
    else if (value && typeof value === 'object') {
      write('{');
      for (const key of Object.keys(value).sort()) {
        const item = (value as Record<string, unknown>)[key];
        if (item !== undefined) { visit(key); visit(item); }
      }
      write('}');
    } else write(JSON.stringify(value) ?? 'null');
    write(';');
  };
  visit({ ...result,
    predictions: [...result.predictions].sort((a, b) => a.id.localeCompare(b.id)),
    chains: [...result.chains].sort((a, b) => a.id.localeCompare(b.id)),
  });
  flush();
  return `sha256-${Array.from(digest.digest(), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** Recognize older localized sample records without weakening the comparison of scientific inputs. */
export function matchesResultFingerprint(result: AF3Result, fingerprint: string) {
  return resultFingerprint(result) === fingerprint || (canonicalSampleNames(result) !== result && resultFingerprint(result, false) === fingerprint);
}
