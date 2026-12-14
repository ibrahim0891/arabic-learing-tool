'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Repeat,
  SkipBack,
  SkipForward,
  Eye,
  EyeOff,
  Sparkles,
  Volume2,
  Compass,
  BookOpen,
  ListMusic,
} from 'lucide-react';
import { MelodicTrack, WordTiming } from '@/lib/types';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Panel } from './ui/Panel';

interface MelodicPlayerProps {
  track: MelodicTrack;
}

interface CachedPhraseAudio {
  objectUrl: string;
  timings: WordTiming[];
}

const VOICE_OPTIONS = [
  { id: 'ar-EG-SalmaNeural', label: 'Salma (Warm)' },
  { id: 'ar-SA-ZariyahNeural', label: 'Zariyah (Crisp)' },
  { id: 'ar-SY-AmanyNeural', label: 'Amany (Lyrical)' },
  { id: 'ar-EG-ShakirNeural', label: 'Shakir (Male)' },
] as const;

const SPEED_OPTIONS = [
  { label: '0.75x Slow', rate: '-25%' },
  { label: '0.9x Rhythm', rate: '-15%' },
  { label: '1.0x Natural', rate: '+0%' },
] as const;

const CLUE_TYPE_LABELS: Record<string, string> = {
  root: 'Root Imagery',
  synonym: 'Related Word',
  expression: 'Idiomatic Flow',
  nuance: 'Context Nuance',
};

export const MelodicPlayer: React.FC<MelodicPlayerProps> = ({ track }) => {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const [isLooping, setIsLooping] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [selectedRate, setSelectedRate] = useState<string>('-15%');
  const [selectedVoice, setSelectedVoice] = useState<string>('ar-EG-SalmaNeural');

  // Progressive reveal state: context clues first, English hidden until tapped
  const [revealTranslation, setRevealTranslation] = useState(false);
  const [revealTranslit, setRevealTranslit] = useState(false);

  // Karaoke highlight state
  const [activeWordIndex, setActiveWordIndex] = useState<number>(-1);
  const [currentTimings, setCurrentTimings] = useState<WordTiming[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCacheRef = useRef<Map<string, CachedPhraseAudio>>(new Map());
  const isLoopingRef = useRef(isLooping);
  const autoAdvanceRef = useRef(autoAdvance);
  const playPhraseRef = useRef<(targetIndex: number, seekMs?: number) => Promise<void>>(async () => { });

  useEffect(() => {
    isLoopingRef.current = isLooping;
    autoAdvanceRef.current = autoAdvance;
  }, [isLooping, autoAdvance]);

  const phrase = track.phrases[phraseIndex] || track.phrases[0];
  const tokens = useMemo(() => {
    if (!phrase?.arabic) return [];
    return phrase.arabic.trim().split(/\s+/).filter(Boolean);
  }, [phrase]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setActiveWordIndex(-1);
  }, []);

  // Cleanup cached object URLs on unmount
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      cache.forEach((entry) => URL.revokeObjectURL(entry.objectUrl));
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;

    const tick = () => {
      const audio = audioRef.current;
      if (!audio || audio.paused || audio.ended) return;

      const nowMs = audio.currentTime * 1000;
      if (currentTimings.length > 0) {
        let found = -1;
        for (let i = 0; i < currentTimings.length; i++) {
          if (nowMs >= currentTimings[i].startMs - 40 && nowMs <= currentTimings[i].endMs + 40) {
            found = i;
            break;
          }
          if (nowMs > currentTimings[i].endMs) {
            found = i;
          }
        }
        setActiveWordIndex(found);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, currentTimings]);

  const fetchOrGetPhraseAudio = useCallback(
    async (text: string, voice: string, rate: string): Promise<CachedPhraseAudio> => {
      const cacheKey = `${voice}::${rate}::${text}`;
      const existing = audioCacheRef.current.get(cacheKey);
      if (existing) return existing;

      const res = await fetch('/api/melodies/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, rate }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to synthesize Arabic audio');
      }

      const data = await res.json();
      const binaryString = atob(data.audioBase64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/mpeg' });
      const objectUrl = URL.createObjectURL(blob);
      const entry: CachedPhraseAudio = {
        objectUrl,
        timings: Array.isArray(data.timings) ? data.timings : [],
      };
      audioCacheRef.current.set(cacheKey, entry);
      return entry;
    },
    []
  );

  const playPhraseAtIndex = useCallback(
    async (targetIndex: number, seekMs?: number) => {
      const targetPhrase = track.phrases[targetIndex];
      if (!targetPhrase?.arabic) return;

      setAudioError(null);
      setIsLoadingAudio(true);

      try {
        const entry = await fetchOrGetPhraseAudio(targetPhrase.arabic, selectedVoice, selectedRate);
        setCurrentTimings(entry.timings);

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;

        if (audio.src !== entry.objectUrl) {
          audio.src = entry.objectUrl;
        }

        audio.onended = () => {
          if (isLoopingRef.current) {
            audio.currentTime = 0;
            void audio.play();
            return;
          }
          if (autoAdvanceRef.current && targetIndex < track.phrases.length - 1) {
            const nextIdx = targetIndex + 1;
            setPhraseIndex(nextIdx);
            setRevealTranslation(false);
            setRevealTranslit(false);
            setActiveWordIndex(-1);
            void playPhraseRef.current(nextIdx);
            return;
          }
          setIsPlaying(false);
          setActiveWordIndex(-1);
        };

        if (typeof seekMs === 'number' && seekMs >= 0) {
          audio.currentTime = seekMs / 1000;
        } else {
          audio.currentTime = 0;
        }

        await audio.play();
        setIsPlaying(true);
      } catch (err: unknown) {
        setAudioError(err instanceof Error ? err.message : 'Unable to play audio');
        setIsPlaying(false);
      } finally {
        setIsLoadingAudio(false);
      }
    },
    [fetchOrGetPhraseAudio, selectedRate, selectedVoice, track.phrases]
  );

  useEffect(() => {
    playPhraseRef.current = playPhraseAtIndex;
  }, [playPhraseAtIndex]);

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (audio && audio.src && audio.currentTime > 0 && !audio.ended) {
      void audio.play();
      setIsPlaying(true);
      return;
    }

    void playPhraseAtIndex(phraseIndex);
  };

  const handleSelectPhrase = (idx: number) => {
    const wasPlaying = isPlaying;
    stopPlayback();
    setPhraseIndex(idx);
    setRevealTranslation(false);
    setRevealTranslit(false);
    setAudioError(null);
    if (wasPlaying) {
      void playPhraseAtIndex(idx);
    }
  };

  const handleWordClick = (wordIdx: number) => {
    const timing = currentTimings[wordIdx];
    if (timing && audioRef.current && audioRef.current.src) {
      audioRef.current.currentTime = Math.max(0, timing.startMs / 1000);
      setActiveWordIndex(wordIdx);
      if (!isPlaying) {
        void audioRef.current.play();
        setIsPlaying(true);
      }
      return;
    }
    void playPhraseAtIndex(phraseIndex, timing?.startMs);
  };

  if (!phrase) return null;

  return (
    <div className="flex flex-col gap-5">
      {/* Track Summary & Phrase Stepper */}
      <Panel padding="md" className="flex flex-col gap-3 border border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="ochre">
                {track.register === 'msa' ? 'Modern Standard Arabic' : 'White Dialect'}
              </Badge>
              <Badge variant="neutral" className="capitalize">
                {track.difficulty}
              </Badge>
              <span className="text-[12px] text-[var(--ink-secondary)]">{track.theme}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3 mt-1">
              <h2 className="text-[20px] leading-[28px] font-bold text-[var(--ink-primary)]">
                {track.titleEn}
              </h2>
              <span className="font-arabic text-[20px] leading-[30px] text-[var(--accent-ochre)]" dir="rtl">
                {track.titleAr}
              </span>
            </div>
          </div>

          {/* Phrase Navigation Pills */}
          <div className="flex items-center gap-1.5">
            {track.phrases.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPhrase(idx)}
                className={`h-8 min-w-8 px-2.5 rounded-[8px] text-[12px] font-semibold transition-all cursor-pointer border ${idx === phraseIndex
                  ? 'bg-[var(--accent-ochre)] text-white border-[var(--accent-ochre)] shadow-2xs'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[13px] leading-[20px] text-[var(--ink-secondary)]">
          {track.situationSummary}
        </p>
      </Panel>

      {/* Main Karaoke Stage */}
      <Panel padding="lg" className="flex flex-col gap-6 border border-[var(--border-subtle)]">
        {/* Step 1: Real-life Situational Framing (Before Translation) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <div className="w-8 h-8 rounded-[8px] bg-[var(--bg-accent-tint)] flex items-center justify-center shrink-0 mt-0.5">
              <Compass className="w-4 h-4 text-[var(--accent-ochre)]" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Real-Life Moment • Phrase {phraseIndex + 1} of {track.phrases.length}
              </span>
              <span className="text-[14px] leading-[20px] font-medium text-[var(--ink-primary)]">
                {phrase.situation}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Tone: {phrase.tone}</Badge>
            {phrase.wovenWords && phrase.wovenWords.length > 0 && (
              <Badge variant="ochre" className="flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>Woven: {phrase.wovenWords.join(' · ')}</span>
              </Badge>
            )}
          </div>
        </div>

        {/* Step 2: Synchronized Karaoke Arabic Display */}
        <div className="py-4 px-2 sm:px-6 rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-col items-center gap-4">
          <div
            dir="rtl"
            className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-3 text-center leading-[2.2]"
          >
            {tokens.map((token, idx) => {
              const isActive = idx === activeWordIndex;
              const isPast = activeWordIndex > idx;
              return (
                <button
                  key={`${phrase.id}_tok_${idx}`}
                  type="button"
                  onClick={() => handleWordClick(idx)}
                  title="Click to jump playback to this word"
                  className={`font-arabic text-[30px] sm:text-[36px] px-2.5 py-0.5 rounded-[10px] transition-all duration-150 cursor-pointer select-text ${isActive
                    ? 'bg-[var(--accent-ochre)] text-white scale-[1.06] shadow-sm font-medium'
                    : isPast
                      ? 'text-[var(--ink-primary)] bg-[var(--bg-accent-tint)]/60'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]'
                    }`}
                >
                  {token}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-[var(--ink-muted)] text-center">
            Tip: Tap any Arabic word to jump straight to its rhythm in the phrase.
          </p>
        </div>

        {/* Transport & Melodic Cadence Controls */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Primary Transport */}
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectPhrase(Math.max(0, phraseIndex - 1))}
                disabled={phraseIndex === 0}
                aria-label="Previous phrase"
              >
                <SkipBack className="w-4 h-4" />
              </Button>

              <Button
                variant="primary"
                size="md"
                onClick={handleTogglePlay}
                isLoading={isLoadingAudio}
                leftIcon={
                  !isLoadingAudio ? (
                    isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />
                  ) : undefined
                }
              >
                {isPlaying ? 'Pause Rhythm' : 'Listen & Follow'}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectPhrase(Math.min(track.phrases.length - 1, phraseIndex + 1))}
                disabled={phraseIndex === track.phrases.length - 1}
                aria-label="Next phrase"
              >
                <SkipForward className="w-4 h-4" />
              </Button>
            </div>

            {/* Loop & Flow Toggles */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="pill"
                size="sm"
                isActive={isLooping}
                onClick={() => setIsLooping((prev) => !prev)}
                leftIcon={<Repeat className="w-3.5 h-3.5" />}
              >
                Loop Phrase
              </Button>
              <Button
                variant="pill"
                size="sm"
                isActive={autoAdvance}
                onClick={() => {
                  const next = !autoAdvance;
                  setAutoAdvance(next);
                  if (next) setIsLooping(false);
                }}
                leftIcon={<ListMusic className="w-3.5 h-3.5" />}
              >
                Auto-Advance
              </Button>
            </div>
          </div>

          {/* Tempo & Voice Selectors */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)] mr-1">
                Cadence:
              </span>
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.rate}
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    setSelectedRate(opt.rate);
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium cursor-pointer transition-colors border ${selectedRate === opt.rate
                    ? 'bg-[var(--bg-accent-tint)] text-[var(--accent-ochre)] border-[var(--accent-ochre)]'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
              <select
                value={selectedVoice}
                onChange={(e) => {
                  stopPlayback();
                  setSelectedVoice(e.target.value);
                }}
                className="px-2.5 py-1 rounded-[6px] text-[12px] bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-ochre)]"
                aria-label="Select Arabic voice"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {audioError && (
            <p className="text-[12px] text-[var(--accent-terracotta)] font-medium">
              {audioError}
            </p>
          )}
        </div>

        {/* Step 3: Arabic Context Clues (Roots, Synonyms, Cultural Nuance) */}
        {phrase.contextClues && phrase.contextClues.length > 0 && (
          <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[var(--accent-ochre)]" />
              <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                Context Clues (Feel the Meaning First)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {phrase.contextClues.map((clue, idx) => (
                <div
                  key={`${phrase.id}_clue_${idx}`}
                  className="p-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--accent-ochre)]">
                      {CLUE_TYPE_LABELS[clue.type] || 'Context'}
                    </span>
                    <span className="font-arabic text-[18px] leading-[26px] text-[var(--ink-primary)]" dir="rtl">
                      {clue.arabic}
                    </span>
                  </div>
                  <p className="text-[12px] leading-[18px] text-[var(--ink-secondary)]">
                    {clue.hint}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: Progressive Reveal (Transliteration & English Hidden Until Tapped) */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={revealTranslation ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setRevealTranslation((prev) => !prev)}
              leftIcon={revealTranslation ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            >
              {revealTranslation ? 'Hide English Meaning' : 'Tap to Reveal English Meaning'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRevealTranslit((prev) => !prev)}
            >
              {revealTranslit ? 'Hide Phonetics' : 'Show Phonetics'}
            </Button>
          </div>

          {(revealTranslation || revealTranslit) && (
            <div className="p-3.5 rounded-[10px] bg-[var(--bg-accent-tint)]/50 border border-[var(--border-subtle)] flex flex-col gap-1.5">
              {revealTranslit && (
                <p className="text-[12px] leading-[18px] text-[var(--ink-secondary)] font-mono">
                  {phrase.transliteration}
                </p>
              )}
              {revealTranslation && (
                <p className="text-[14px] leading-[21px] text-[var(--ink-primary)] font-medium">
                  &ldquo;{phrase.english}&rdquo;
                </p>
              )}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
};
