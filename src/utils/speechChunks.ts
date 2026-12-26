export interface TextSpanChunk {
  index: number;
  rawText: string;
  spokenText: string;
  start: number;
  end: number;
}

/**
 * Cleans markdown/bullet characters so TTS reads the exact words naturally
 * without pronouncing asterisks, hashes, or bullet symbols.
 */
export function cleanForSpeech(input: string): string {
  return input
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^\s*[-–—•]\s+/gm, '')
    .replace(/\s*\|\s*/g, '، ')
    .replace(/\n+/g, '. ')
    .replace(/[•·*_`#>~]+/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a full answer into ordered, non-overlapping character spans covering
 * 100% of the readable content. Keeps each chunk under `maxLen` so Chrome/Android
 * SpeechSynthesis never hits the ~15-second silent cutoff on long reports.
 */
export function splitIntoSpans(fullText: string, maxLen = 155): TextSpanChunk[] {
  if (!fullText || !fullText.trim()) return [];

  // Break into natural line/sentence units while preserving exact character offsets
  const unitRegex = /[^.!؟?\n]+(?:[.!؟?\n]+|$)/g;
  const rawUnits: Array<{ start: number; end: number; text: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = unitRegex.exec(fullText)) !== null) {
    if (!m[0]) break;
    const start = m.index;
    const end = m.index + m[0].length;
    if (cleanForSpeech(m[0])) {
      rawUnits.push({ start, end, text: m[0] });
    }
  }

  // Sub-split any single unit that exceeds maxLen on commas, semicolons, or whitespace
  const safeUnits: Array<{ start: number; end: number; text: string }> = [];
  for (const unit of rawUnits) {
    if (unit.text.length <= maxLen) {
      safeUnits.push(unit);
      continue;
    }

    let cursor = unit.start;
    const slice = unit.text;
    let localPos = 0;

    while (localPos < slice.length) {
      const remaining = slice.length - localPos;
      if (remaining <= maxLen) {
        const part = slice.slice(localPos);
        if (cleanForSpeech(part)) {
          safeUnits.push({ start: cursor, end: cursor + part.length, text: part });
        }
        break;
      }

      const windowText = slice.slice(localPos, localPos + maxLen);
      // Prefer breaking on comma/semicolon, then space
      let breakAt = Math.max(
        windowText.lastIndexOf('،'),
        windowText.lastIndexOf(','),
        windowText.lastIndexOf(';'),
        windowText.lastIndexOf('؛')
      );
      if (breakAt < Math.floor(maxLen * 0.4)) {
        breakAt = windowText.lastIndexOf(' ');
      }
      if (breakAt < Math.floor(maxLen * 0.25)) {
        breakAt = maxLen - 1;
      }

      const endLocal = localPos + breakAt + 1;
      const part = slice.slice(localPos, endLocal);
      if (cleanForSpeech(part)) {
        safeUnits.push({ start: cursor, end: cursor + part.length, text: part });
      }
      cursor += part.length;
      localPos = endLocal;
    }
  }

  // Merge adjacent short units up to maxLen for smooth, natural, uninterrupted flow
  const merged: TextSpanChunk[] = [];
  let current: { start: number; end: number } | null = null;

  const flush = () => {
    if (!current) return;
    const rawText = fullText.slice(current.start, current.end);
    const spokenText = cleanForSpeech(rawText);
    if (spokenText) {
      merged.push({
        index: merged.length,
        rawText,
        spokenText,
        start: current.start,
        end: current.end,
      });
    }
    current = null;
  };

  for (const unit of safeUnits) {
    if (!current) {
      current = { start: unit.start, end: unit.end };
      continue;
    }
    const combinedLen = cleanForSpeech(fullText.slice(current.start, unit.end)).length;
    if (combinedLen <= maxLen) {
      current.end = unit.end;
    } else {
      flush();
      current = { start: unit.start, end: unit.end };
    }
  }
  flush();

  return merged;
}

/**
 * Extracts completed full lines or sentences from a streaming buffer so voice
 * starts promptly without cutting mid-sentence or spamming tiny fragments.
 */
export function extractStreamSegments(
  buffer: string,
  maxSegmentLen = 190
): { ready: string[]; rest: string } {
  const ready: string[] = [];
  let remaining = buffer;

  while (remaining.length > 0) {
    const lineOrSentence = remaining.match(/^([\s\S]*?(?:[.!؟?]+\s+|\n+))/);
    if (lineOrSentence) {
      const candidate = lineOrSentence[1];
      const cleaned = cleanForSpeech(candidate);
      if (cleaned.length >= 16) {
        if (cleaned.length <= maxSegmentLen) {
          ready.push(candidate);
          remaining = remaining.slice(candidate.length);
          continue;
        }
        // Long sentence — split cleanly using splitIntoSpans, keeping everything complete
        const spans = splitIntoSpans(candidate, maxSegmentLen);
        for (const sp of spans) ready.push(sp.rawText);
        remaining = remaining.slice(candidate.length);
        continue;
      }
    }

    // Safety release if a single unpunctuated stream grows longer than maxSegmentLen
    if (remaining.length >= maxSegmentLen) {
      const windowText = remaining.slice(0, maxSegmentLen);
      let breakAt = Math.max(
        windowText.lastIndexOf('،'),
        windowText.lastIndexOf(','),
        windowText.lastIndexOf(';')
      );
      if (breakAt < Math.floor(maxSegmentLen * 0.45)) {
        breakAt = windowText.lastIndexOf(' ');
      }
      if (breakAt > 20) {
        ready.push(remaining.slice(0, breakAt + 1));
        remaining = remaining.slice(breakAt + 1);
        continue;
      }
    }

    break;
  }

  return { ready, rest: remaining };
}
