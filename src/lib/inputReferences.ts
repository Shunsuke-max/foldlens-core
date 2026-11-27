type ImportedPath = { path: string; originalPath?: string };

function normalizedPath(path: string) {
  if (/^(?:\/|[a-z]:\/)/i.test(path)) return undefined;
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') { if (!parts.length) return undefined; parts.pop(); }
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/** Resolve only imported files. Prefer the JSON-relative path before a flattened-import fallback. */
export function resolveImportedReference<T extends ImportedPath>(files: T[], inputPath: string, reference: unknown): T | undefined {
  if (typeof reference !== 'string') return undefined;
  const ref = reference.replace(/\\/g, '/');
  if (/^(?:\/|[a-z]:\/)/i.test(ref)) return undefined;
  const source = inputPath.replace(/\\/g, '/');
  const parent = source.slice(0, source.lastIndexOf('/') + 1);
  const matches = (path: string | undefined) => path === undefined ? [] : files.filter(file => (
    [file.path, file.originalPath, /\.(?:cif|mmcif|json|csv)\.zst$/i.test(file.path) ? file.path.slice(0, -4) : undefined]
      .some(alias => alias !== undefined && normalizedPath(alias.replace(/\\/g, '/')) === path)
  ));
  const relative = matches(normalizedPath(parent + ref));
  const resolved = relative.length ? relative : matches(normalizedPath(ref));
  return resolved.length === 1 ? resolved[0] : undefined;
}
