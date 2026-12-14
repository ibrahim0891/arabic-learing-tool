import { NextRequest, NextResponse } from 'next/server';
import {
  ARABIC_TTS_VOICES,
  cacheTimedAudio,
  getCachedTimedAudio,
  isSupportedVoice,
  synthesizeArabicWithTimings,
} from '@/lib/tts';

export const runtime = 'nodejs';

const MAX_TEXT_LENGTH = 800;
const ALLOWED_RATES = new Set(['-25%', '-20%', '-15%', '-10%', '+0%']);

export async function POST(req: NextRequest) {
  let body: { text?: unknown; voice?: unknown; rate?: unknown };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Text is required' }, { status: 400 });
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json({ error: `Text must be ${MAX_TEXT_LENGTH} characters or fewer` }, { status: 400 });
  }

  const voice = typeof body.voice === 'string' && body.voice ? body.voice : undefined;
  if (voice && !isSupportedVoice(voice)) {
    return NextResponse.json(
      { error: `Unsupported voice. Use one of: ${ARABIC_TTS_VOICES.join(', ')}` },
      { status: 400 }
    );
  }

  const rate = typeof body.rate === 'string' && ALLOWED_RATES.has(body.rate) ? body.rate : '-15%';
  const voices = voice ? [voice] : ARABIC_TTS_VOICES;
  const cacheKey = `${voices[0]}::${rate}::${text}`;

  const cached = getCachedTimedAudio(cacheKey);
  if (cached) {
    return NextResponse.json({
      audioBase64: cached.audio.toString('base64'),
      mimeType: 'audio/mpeg',
      timings: cached.timings,
    });
  }

  try {
    const result = await synthesizeArabicWithTimings(text, { voices, rate });
    cacheTimedAudio(cacheKey, result);

    return NextResponse.json({
      audioBase64: result.audio.toString('base64'),
      mimeType: 'audio/mpeg',
      timings: result.timings,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[api/melodies/tts] synthesis failed:', message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
