const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts the 11-char YouTube video ID from any common URL form
 * (watch?v=, youtu.be/, shorts/, embed/, live/, m.youtube) or a bare ID. Returns null if invalid.
 */
export function parseYouTubeId(input: string): string | null {
  const value = input.trim();
  if (ID.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    if (!id) {
      const [, kind, rest] = url.pathname.split('/');
      if (['shorts', 'embed', 'live', 'v'].includes(kind)) id = rest ?? null;
    }
  }
  return id && ID.test(id) ? id : null;
}

export function isValidYouTubeId(id: string): boolean {
  return ID.test(id);
}
