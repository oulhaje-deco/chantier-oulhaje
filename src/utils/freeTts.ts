/**
 * Optional ElevenLabs free-tier TTS client with automatic, silent fallback
 * to the 100% free browser speechSynthesis engine.
 * Never prompts for payment or API keys and never blocks speech.
 */

let statusChecked = false;
let elevenLabsAvailable = false;
let cooldownUntilMs = 0;

const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;

export function prefetchFreeTtsStatus(): void {
  if (typeof window === 'undefined' || statusChecked) return;
  statusChecked = true;
  void fetch('/api/free-status', { method: 'GET' })
    .then((res) => (res.ok ? (res.json() as Promise<{ elevenLabsConfigured?: boolean }>) : null))
    .then((json) => {
      elevenLabsAvailable = Boolean(json?.elevenLabsConfigured);
    })
    .catch(() => {
      elevenLabsAvailable = false;
    });
}

/**
 * Synchronous check so free browser speechSynthesis runs inside the user gesture
 * with zero delay whenever ElevenLabs is unset or its free quota is exhausted.
 */
export function isElevenLabsReadySync(): boolean {
  if (typeof window === 'undefined') return false;
  if (!elevenLabsAvailable) return false;
  return Date.now() >= cooldownUntilMs;
}

export interface ElevenLabsAudioResult {
  blobUrl: string;
  dispose: () => void;
}

/**
 * Fetches MP3 audio from the optional server-side ElevenLabs proxy.
 * Returns null whenever unconfigured, quota is exhausted, offline, or slow,
 * so the caller immediately falls back to browser speechSynthesis.
 */
export async function fetchElevenLabsAudio(
  text: string,
  lang: string,
  signal?: AbortSignal
): Promise<ElevenLabsAudioResult | null> {
  if (!isElevenLabsReadySync()) return null;

  const trimmed = text.trim().slice(0, 600);
  if (!trimmed) return null;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: trimmed, lang }),
      signal,
    });

    if (!res.ok) {
      cooldownUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('audio/')) {
      try {
        const data = (await res.json()) as { reason?: string };
        if (data.reason === 'not_configured') {
          elevenLabsAvailable = false;
        } else if (data.reason === 'quota_exhausted') {
          cooldownUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
        }
      } catch {
        // ignore JSON parse error and fall back silently
      }
      return null;
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;

    const blobUrl = URL.createObjectURL(blob);
    return {
      blobUrl,
      dispose: () => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return null;
  }
}
