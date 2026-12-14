/**
 * Server-side Arabic text-to-speech built on the Microsoft Edge "Read Aloud"
 * neural voices (the same models behind Azure Neural TTS, without an API key).
 *
 * This replaces the old `translate.google.com/translate_tts` endpoint, which
 * used a pre-neural concatenative voice and sounded heavily robotic.
 */

import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { WordTiming } from './types';

/**
 * Arabic voices tried in order. The first one that synthesises successfully
 * wins; the rest act as failover if a single voice is rejected.
 */
export const ARABIC_TTS_VOICES = [
  'ar-EG-SalmaNeural', // Female, Egyptian — clear MSA delivery, warm tone
  'ar-SA-ZariyahNeural', // Female, Saudi
  'ar-SY-AmanyNeural', // Female, Syrian — very crisp articulation
  'ar-EG-ShakirNeural', // Male, Egyptian
] as const;

export type ArabicTtsVoice = (typeof ARABIC_TTS_VOICES)[number];

export const TTS_MIME_TYPE = 'audio/mpeg';

/** Slightly slower than natural speech so learners can follow the harakat. */
const DEFAULT_RATE = '-10%';
const DEFAULT_PITCH = '+0Hz';

/** Edge TTS is happiest with short requests, so long text is chunked. */
const MAX_CHUNK_LENGTH = 500;

/** Keeps the in-process cache from growing without bound. */
const MAX_CACHE_ENTRIES = 500;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;

const audioCache = new Map<string, Buffer>();
let cachedBytes = 0;

export interface SynthesizedPhraseResult {
  audio: Buffer;
  timings: WordTiming[];
}

const timedAudioCache = new Map<string, SynthesizedPhraseResult>();
let timedCachedBytes = 0;

export function getCachedTimedAudio(key: string): SynthesizedPhraseResult | undefined {
  const cached = timedAudioCache.get(key);
  if (cached) {
    timedAudioCache.delete(key);
    timedAudioCache.set(key, cached);
  }
  return cached;
}

export function cacheTimedAudio(key: string, result: SynthesizedPhraseResult): void {
  const existing = timedAudioCache.get(key);
  if (existing) {
    timedCachedBytes -= existing.audio.length;
    timedAudioCache.delete(key);
  }

  timedAudioCache.set(key, result);
  timedCachedBytes += result.audio.length;

  while (timedAudioCache.size > MAX_CACHE_ENTRIES || timedCachedBytes > MAX_CACHE_BYTES) {
    const oldest = timedAudioCache.keys().next();
    if (oldest.done) break;
    const evicted = timedAudioCache.get(oldest.value);
    timedAudioCache.delete(oldest.value);
    timedCachedBytes -= evicted?.audio.length ?? 0;
  }
}

export interface SynthesizeOptions {
  voices?: readonly string[];
  rate?: string;
  pitch?: string;
  /** Per-voice timeout in milliseconds. */
  timeoutMs?: number;
}

export function isSupportedVoice(voice: string | null | undefined): voice is ArabicTtsVoice {
  return !!voice && (ARABIC_TTS_VOICES as readonly string[]).includes(voice);
}

export function getCachedAudio(text: string): Buffer | undefined {
  const cached = audioCache.get(text);
  if (cached) {
    // Refresh recency for the simple LRU behaviour.
    audioCache.delete(text);
    audioCache.set(text, cached);
  }
  return cached;
}

export function cacheAudio(text: string, audio: Buffer): void {
  const existing = audioCache.get(text);
  if (existing) {
    cachedBytes -= existing.length;
    audioCache.delete(text);
  }

  audioCache.set(text, audio);
  cachedBytes += audio.length;

  while (audioCache.size > MAX_CACHE_ENTRIES || cachedBytes > MAX_CACHE_BYTES) {
    const oldest = audioCache.keys().next();
    if (oldest.done) break;
    const evicted = audioCache.get(oldest.value);
    audioCache.delete(oldest.value);
    cachedBytes -= evicted?.length ?? 0;
  }
}

/**
 * Synthesises Arabic speech and returns MP3 bytes.
 *
 * Tries every voice in `options.voices` (or the defaults) until one succeeds,
 * so a transient rejection from a single voice does not break playback.
 */
export async function synthesizeArabic(text: string, options: SynthesizeOptions = {}): Promise<Buffer> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Text is required for speech synthesis');
  }

  const voices = options.voices?.length ? options.voices : ARABIC_TTS_VOICES;
  const chunks = splitIntoChunks(trimmed, MAX_CHUNK_LENGTH);

  let lastError: unknown;
  for (const voice of voices) {
    try {
      const parts: Buffer[] = [];
      for (const chunk of chunks) {
        parts.push(await synthesizeChunk(chunk, voice, options));
      }
      return Buffer.concat(parts);
    } catch (error) {
      lastError = error;
      console.warn(`[tts] voice ${voice} failed:`, error instanceof Error ? error.message : error);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Speech synthesis failed');
}

export async function synthesizeArabicWithTimings(
  text: string,
  options: SynthesizeOptions = {}
): Promise<SynthesizedPhraseResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Text is required for speech synthesis');
  }

  const voices = options.voices?.length ? options.voices : ARABIC_TTS_VOICES;
  let lastError: unknown;

  for (const voice of voices) {
    try {
      const { audio, rawWordBoundaries } = await synthesizeChunkWithMetadata(trimmed, voice, options);
      const timings = alignWordTimings(trimmed, rawWordBoundaries, audio.length);
      return { audio, timings };
    } catch (error) {
      lastError = error;
      console.warn(`[tts] timed synthesis with ${voice} failed:`, error instanceof Error ? error.message : error);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Speech synthesis failed');
}

interface RawWordBoundary {
  text: string;
  offsetMs: number;
  durationMs: number;
}

function synthesizeChunkWithMetadata(
  text: string,
  voice: string,
  options: SynthesizeOptions
): Promise<{ audio: Buffer; rawWordBoundaries: RawWordBoundary[] }> {
  const timeoutMs = options.timeoutMs ?? 15000;

  return new Promise((resolve, reject) => {
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: timeoutMs,
      synthesisTimeoutMs: timeoutMs,
    });

    let settled = false;
    const audioChunks: Buffer[] = [];
    const rawWordBoundaries: RawWordBoundary[] = [];

    const settle = (error: unknown, audio?: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        tts.close();
      } catch {
        // Socket already gone.
      }
      if (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      } else {
        resolve({ audio: audio ?? Buffer.alloc(0), rawWordBoundaries });
      }
    };

    const timer = setTimeout(() => settle(new Error('Speech synthesis timed out')), timeoutMs);

    void (async () => {
      try {
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
          wordBoundaryEnabled: true,
        });

        const { audioStream, metadataStream } = tts.toStream(escapeSsml(text), {
          rate: options.rate ?? DEFAULT_RATE,
          pitch: options.pitch ?? DEFAULT_PITCH,
        });

        if (metadataStream) {
          metadataStream.on('data', (chunk: Buffer | string) => {
            const raw = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
            try {
              const parsed = JSON.parse(raw);
              const entries = Array.isArray(parsed?.Metadata) ? parsed.Metadata : [parsed];
              for (const entry of entries) {
                if (entry?.Type === 'WordBoundary' && entry?.Data) {
                  const offsetTicks = Number(entry.Data.Offset ?? 0);
                  const durationTicks = Number(entry.Data.Duration ?? 0);
                  const wordText = String(entry.Data.text?.Text ?? '');
                  rawWordBoundaries.push({
                    text: wordText,
                    offsetMs: Math.round(offsetTicks / 10_000),
                    durationMs: Math.max(80, Math.round(durationTicks / 10_000)),
                  });
                }
              }
            } catch {
              // Ignore partial or non-JSON metadata frames
            }
          });
        }

        audioStream.on('data', (chunk: Buffer | string) => {
          audioChunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk));
        });
        audioStream.on('end', () => {
          const audio = Buffer.concat(audioChunks);
          if (audio.length === 0) {
            settle(new Error(`No audio returned by voice ${voice}`));
            return;
          }
          settle(null, audio);
        });
        audioStream.on('error', (error: Error) => settle(error));
      } catch (error) {
        settle(error);
      }
    })();
  });
}

function stripDiacriticsAndPunct(str: string): string {
  return str
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[.,!?؟؛،:"'«»()\[\]]/g, '')
    .trim();
}

/**
 * Maps Edge TTS WordBoundary events onto the whitespace-split display tokens.
 * Falls back to proportional character-length timing if boundaries are missing.
 */
function alignWordTimings(
  phrase: string,
  boundaries: RawWordBoundary[],
  audioByteLength: number
): WordTiming[] {
  const tokens = phrase.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  // 24kHz 48kbps MP3 = ~6000 bytes/sec -> rough duration estimate for fallback
  const estimatedTotalMs = Math.max(1200, Math.round((audioByteLength / 6000) * 1000));

  if (boundaries.length === 0) {
    return buildProportionalTimings(tokens, 0, estimatedTotalMs);
  }

  // Filter out pure punctuation boundaries
  const wordBoundaries = boundaries.filter((b) => stripDiacriticsAndPunct(b.text).length > 0);
  if (wordBoundaries.length === 0) {
    return buildProportionalTimings(tokens, 0, estimatedTotalMs);
  }

  // Exact count match: 1-to-1 mapping
  if (wordBoundaries.length === tokens.length) {
    return tokens.map((word, idx) => {
      const b = wordBoundaries[idx];
      const nextB = wordBoundaries[idx + 1];
      const startMs = b.offsetMs;
      const endMs = nextB ? Math.max(b.offsetMs + b.durationMs, nextB.offsetMs) : b.offsetMs + b.durationMs;
      return { index: idx, word, startMs, endMs };
    });
  }

  // Greedy normalized alignment when Edge TTS splits or merges tokens (e.g. clitics)
  const timings: WordTiming[] = [];
  let bIdx = 0;

  for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
    const tokenClean = stripDiacriticsAndPunct(tokens[tIdx]);
    if (bIdx < wordBoundaries.length) {
      const b = wordBoundaries[bIdx];
      const startMs = b.offsetMs;
      let endMs = b.offsetMs + b.durationMs;
      let consumed = stripDiacriticsAndPunct(b.text);
      bIdx++;

      // Absorb extra sub-boundaries if Edge TTS split a single whitespace token
      while (
        bIdx < wordBoundaries.length &&
        consumed.length < tokenClean.length &&
        tokenClean.startsWith(consumed + stripDiacriticsAndPunct(wordBoundaries[bIdx].text))
      ) {
        const extra = wordBoundaries[bIdx];
        consumed += stripDiacriticsAndPunct(extra.text);
        endMs = Math.max(endMs, extra.offsetMs + extra.durationMs);
        bIdx++;
      }

      timings.push({ index: tIdx, word: tokens[tIdx], startMs, endMs });
    } else {
      const prevEnd = timings[timings.length - 1]?.endMs ?? 0;
      const remainingTokens = tokens.slice(tIdx);
      const remainingMs = Math.max(remainingTokens.length * 280, estimatedTotalMs - prevEnd);
      const tail = buildProportionalTimings(remainingTokens, prevEnd, prevEnd + remainingMs, tIdx);
      timings.push(...tail);
      break;
    }
  }

  return timings;
}

function buildProportionalTimings(
  tokens: string[],
  startMs: number,
  endMs: number,
  startIndex = 0
): WordTiming[] {
  const weights = tokens.map((t) => Math.max(2, stripDiacriticsAndPunct(t).length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
  const span = Math.max(300, endMs - startMs);

  let cursor = startMs;
  return tokens.map((word, i) => {
    const share = Math.round((weights[i] / totalWeight) * span);
    const wordStart = cursor;
    const wordEnd = i === tokens.length - 1 ? endMs : cursor + share;
    cursor = wordEnd;
    return {
      index: startIndex + i,
      word,
      startMs: wordStart,
      endMs: Math.max(wordStart + 80, wordEnd),
    };
  });
}

function synthesizeChunk(text: string, voice: string, options: SynthesizeOptions): Promise<Buffer> {
  const timeoutMs = options.timeoutMs ?? 15000;

  return new Promise<Buffer>((resolve, reject) => {
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: timeoutMs,
      synthesisTimeoutMs: timeoutMs,
    });

    let settled = false;
    const audioChunks: Buffer[] = [];

    const settle = (error: unknown, audio?: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        tts.close();
      } catch {
        // Socket already gone — nothing to clean up.
      }
      if (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      } else {
        resolve(audio ?? Buffer.alloc(0));
      }
    };

    const timer = setTimeout(() => settle(new Error('Speech synthesis timed out')), timeoutMs);

    void (async () => {
      try {
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

        const { audioStream } = tts.toStream(escapeSsml(text), {
          rate: options.rate ?? DEFAULT_RATE,
          pitch: options.pitch ?? DEFAULT_PITCH,
        });

        audioStream.on('data', (chunk: Buffer | string) => {
          audioChunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk));
        });
        audioStream.on('end', () => {
          const audio = Buffer.concat(audioChunks);
          if (audio.length === 0) {
            settle(new Error(`No audio returned by voice ${voice}`));
            return;
          }
          settle(null, audio);
        });
        audioStream.on('error', (error: Error) => settle(error));
      } catch (error) {
        settle(error);
      }
    })();
  });
}

/**
 * Splits text on sentence boundaries (then on whitespace) so each Edge TTS
 * request stays within the service's reliable limits.
 */
function splitIntoChunks(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text];

  const sentences = text
    .split(/(?<=[.!?؟؛،:\n])\s+/u)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    if (sentence.length > maxLength) {
      pushCurrent();
      // Hard-wrap any single oversized sentence on word boundaries.
      let buffer = '';
      for (const word of sentence.split(/\s+/)) {
        if (`${buffer} ${word}`.trim().length > maxLength) {
          if (buffer) chunks.push(buffer.trim());
          buffer = word;
        } else {
          buffer = `${buffer} ${word}`.trim();
        }
      }
      if (buffer.trim()) chunks.push(buffer.trim());
      continue;
    }

    if (`${current} ${sentence}`.trim().length > maxLength) {
      pushCurrent();
      current = sentence;
    } else {
      current = `${current} ${sentence}`.trim();
    }
  }

  pushCurrent();
  return chunks.length ? chunks : [text];
}

/** The Edge TTS client inserts the text verbatim into SSML, so escape it. */
function escapeSsml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
