const SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const NON_HIERARCHICAL_SCHEME_RE =
  /^(?:mailto|tel|sms|sip|sips|data|javascript|vbscript|about|urn|blob|cid):/i;
const PLAIN_EMAIL_RE = /^[^:\s/@]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const BARE_HOST_RE =
  /^(?:[^\s/@]+@)?(?:localhost|\[[0-9a-fA-F:]+\]|\d{1,3}(?:\.\d{1,3}){3}|[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)(?::\d{1,5})?(?:[/?#].*)?$/;

export function tryDecodeWholeEncodedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }
  if (SCHEME_PREFIX_RE.test(trimmed)) {
    return null;
  }
  if (!/%[0-9a-fA-F]{2}/.test(trimmed)) {
    return null;
  }
  let cur = trimmed;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(cur);
      if (next === cur) {
        break;
      }
      cur = next;
      if (SCHEME_PREFIX_RE.test(cur)) {
        try {
          new URL(cur);
          return cur;
        } catch {
          // Keep trying another decode layer
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

function stripCredentialsFromSingleLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) {
    return line;
  }

  const decodedTarget = tryDecodeWholeEncodedUrl(trimmed);
  if (decodedTarget) {
    try {
      const u = new URL(decodedTarget);
      if (u.username || u.password) {
        return '';
      }
    } catch {
      // ignore
    }
  }

  if (SCHEME_PREFIX_RE.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString();
      }
      return line;
    } catch {
      return trimmed.replace(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/?#\s@]+)@/, '$1');
    }
  }

  if (trimmed.startsWith('//') && trimmed.length > 2) {
    try {
      const u = new URL(`https:${trimmed}`);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString().replace(/^https:/, '');
      }
      return line;
    } catch {
      return trimmed.replace(/^(\/\/)([^/?#\s@]+)@/, '$1');
    }
  }

  if (
    !NON_HIERARCHICAL_SCHEME_RE.test(trimmed) &&
    !PLAIN_EMAIL_RE.test(trimmed) &&
    BARE_HOST_RE.test(trimmed)
  ) {
    try {
      const u = new URL(`https://${trimmed}`);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString().replace(/^https:\/\//, '');
      }
    } catch {
      // ignore
    }
  }

  return line;
}

export function stripCredentialsFromUrlText(raw: string): string {
  if (!raw) {
    return raw;
  }
  if (!raw.includes('\n') && !raw.includes('\r')) {
    return stripCredentialsFromSingleLine(raw);
  }
  return raw
    .split(/\r?\n/)
    .map((line) => stripCredentialsFromSingleLine(line))
    .join('\n');
}
