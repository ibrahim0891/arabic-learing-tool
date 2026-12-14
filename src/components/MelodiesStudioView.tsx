'use client';

import React, { useEffect, useState } from 'react';
import {
  Music,
  Sparkles,
  Plus,
  Trash2,
  Loader2,
  Wand2,
  X,
} from 'lucide-react';
import { ArabicRegister, MelodicTrack } from '@/lib/types';
import { MelodicPlayer } from './MelodicPlayer';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Panel } from './ui/Panel';

const PRESET_THEMES = [
  { id: 'hospitality', label: 'Hospitality & Welcoming', arabic: 'الضِّيَافَةُ وَالتَّرْحِيب' },
  { id: 'coffee', label: 'Morning Coffee & Small Talk', arabic: 'قَهْوَةُ الصَّبَاح' },
  { id: 'gratitude', label: 'Warm Gratitude & Blessings', arabic: 'الشُّكْرُ وَالدُّعَاء' },
  { id: 'surprise', label: 'Expressing Surprise & Joy', arabic: 'التَّعَجُّبُ وَالْفَرَح' },
  { id: 'market', label: 'Friendly Market Chat', arabic: 'حَدِيثُ السُّوق' },
  { id: 'calm', label: 'Calm Focus & Encouragement', arabic: 'الْهُدُوءُ وَالتَّشْجِيع' },
];

export const MelodiesStudioView: React.FC = () => {
  const [tracks, setTracks] = useState<MelodicTrack[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string>('');
  const [isLoadingTracks, setIsLoadingTracks] = useState(true);

  // Generator modal/drawer state
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState(PRESET_THEMES[0].label);
  const [customPrompt, setCustomPrompt] = useState('');
  const [register, setRegister] = useState<ArabicRegister>('white_dialect');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [phraseCount, setPhraseCount] = useState<number>(5);
  const [includeKnownWords, setIncludeKnownWords] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const loadTracks = async () => {
      setIsLoadingTracks(true);
      try {
        const res = await fetch('/api/melodies');
        if (res.ok) {
          const data = await res.json();
          const list: MelodicTrack[] = Array.isArray(data.tracks) ? data.tracks : [];
          setTracks(list);
          if (list.length > 0) {
            setActiveTrackId(list[0].id);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch melodic tracks:', err);
      } finally {
        setIsLoadingTracks(false);
      }
    };
    void loadTracks();
  }, []);

  const activeTrack = tracks.find((t) => t.id === activeTrackId) || tracks[0] || null;

  const handleGenerateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const res = await fetch('/api/melodies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme: selectedTheme,
          customPrompt: customPrompt.trim(),
          register,
          difficulty,
          phraseCount,
          includeKnownWords,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.track) {
        throw new Error(data.error || 'Failed to generate melodic track');
      }

      const created: MelodicTrack = data.track;
      setTracks((prev) => [created, ...prev]);
      setActiveTrackId(created.id);
      setCustomPrompt('');
      setIsGeneratorOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate track');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteTrack = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch(`/api/melodies?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      setTracks((prev) => {
        const filtered = prev.filter((t) => t.id !== id);
        if (activeTrackId === id) {
          setActiveTrackId(filtered[0]?.id || '');
        }
        return filtered;
      });
    } catch (err) {
      console.warn('Failed to delete track:', err);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Badge variant="ochre" className="flex items-center gap-1.5">
              <Music className="w-3 h-3" />
              <span>Melodic &amp; Context-First</span>
            </Badge>
          </div>
          <h1 className="text-[24px] sm:text-[28px] leading-[34px] font-bold text-[var(--ink-primary)] tracking-tight">
            Melodic Phrase Studio
          </h1>
          <p className="text-[14px] leading-[21px] text-[var(--ink-secondary)] max-w-2xl">
            Absorb Arabic naturally through rhythmic karaoke playback, real-life context clues, and your own vocabulary woven into living phrases — before seeing any English translation.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setIsGeneratorOpen((prev) => !prev)}
        >
          {isGeneratorOpen ? 'Close Generator' : 'New Melodic Track'}
        </Button>
      </div>

      {/* Expandable Track Generator */}
      {isGeneratorOpen && (
        <Panel padding="lg" className="border border-[var(--accent-ochre)]/40 bg-[var(--bg-surface)]">
          <form onSubmit={handleGenerateTrack} className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[var(--accent-ochre)]" />
                <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                  Create a Contextual Melodic Track
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsGeneratorOpen(false)}
                className="p-1 rounded-[6px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="Close generator"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Preset Themes */}
            <div className="flex flex-col gap-2">
              <label className="text-[12px] font-semibold text-[var(--ink-secondary)] uppercase tracking-wider">
                Choose a Preset Situation
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {PRESET_THEMES.map((preset) => {
                  const active = selectedTheme === preset.label && !customPrompt.trim();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedTheme(preset.label);
                        setCustomPrompt('');
                      }}
                      className={`p-3 rounded-[10px] border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${active
                        ? 'bg-[var(--bg-accent-tint)] border-[var(--accent-ochre)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                    >
                      <span className="font-arabic text-[16px] text-[var(--accent-ochre)]" dir="rtl">
                        {preset.arabic}
                      </span>
                      <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Situation */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="melody-custom-prompt"
                className="text-[12px] font-semibold text-[var(--ink-secondary)] uppercase tracking-wider"
              >
                Or Describe Your Own Real-Life Moment (Optional)
              </label>
              <input
                id="melody-custom-prompt"
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="e.g., Asking a neighbor how their family is doing on a rainy evening"
                className="w-full px-3.5 py-2.5 rounded-[8px] text-[14px] bg-[var(--bg-canvas)] text-[var(--ink-primary)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-ochre)]"
              />
            </div>

            {/* Register, Difficulty, Phrase Count, Vocab Weaving */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)] uppercase tracking-wider">
                  Arabic Register
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="pill"
                    size="sm"
                    isActive={register === 'white_dialect'}
                    onClick={() => setRegister('white_dialect')}
                    className="flex-1"
                  >
                    White Dialect
                  </Button>
                  <Button
                    type="button"
                    variant="pill"
                    size="sm"
                    isActive={register === 'msa'}
                    onClick={() => setRegister('msa')}
                    className="flex-1"
                  >
                    MSA (Fusha)
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)] uppercase tracking-wider">
                  Difficulty
                </span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
                  className="px-3 py-2 rounded-[8px] text-[13px] bg-[var(--bg-canvas)] text-[var(--ink-primary)] border border-[var(--border-subtle)]"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)] uppercase tracking-wider">
                  Phrases in Track
                </span>
                <select
                  value={phraseCount}
                  onChange={(e) => setPhraseCount(Number(e.target.value))}
                  className="px-3 py-2 rounded-[8px] text-[13px] bg-[var(--bg-canvas)] text-[var(--ink-primary)] border border-[var(--border-subtle)]"
                >
                  <option value={4}>4 Phrases</option>
                  <option value={5}>5 Phrases</option>
                  <option value={6}>6 Phrases</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeKnownWords}
                  onChange={(e) => setIncludeKnownWords(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-ochre)] rounded"
                />
                <span className="text-[13px] text-[var(--ink-primary)] font-medium">
                  Weave words from my Library &amp; SRS review queue naturally into phrases
                </span>
              </label>

              <Button
                type="submit"
                variant="primary"
                isLoading={isGenerating}
                leftIcon={!isGenerating ? <Sparkles className="w-4 h-4" /> : undefined}
              >
                {isGenerating ? 'Composing Phrases...' : 'Generate Melodic Track'}
              </Button>
            </div>

            {errorMsg && (
              <p className="text-[13px] text-[var(--accent-terracotta)]">{errorMsg}</p>
            )}
          </form>
        </Panel>
      )}

      {/* Main Content Grid: Saved Tracks List + Active Karaoke Player */}
      {isLoadingTracks ? (
        <Panel padding="lg" className="flex items-center justify-center py-16 gap-3">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-ochre)]" />
          <span className="text-[14px] text-[var(--ink-secondary)]">Loading melodic tracks...</span>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Track Playlist (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Your Phrase Tracks ({tracks.length})
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {tracks.map((track) => {
                const isSelected = activeTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => setActiveTrackId(track.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveTrackId(track.id);
                      }
                    }}
                    className={`p-3.5 rounded-[12px] border transition-all cursor-pointer flex flex-col gap-1.5 ${isSelected
                      ? 'bg-[var(--bg-accent-tint)]/60 border-[var(--accent-ochre)] shadow-xs'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-arabic text-[18px] leading-[26px] text-[var(--accent-ochre)]" dir="rtl">
                        {track.titleAr}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteTrack(track.id, e)}
                        className="p-1 rounded-[6px] text-[var(--ink-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                        title="Delete track"
                        aria-label={`Delete ${track.titleEn}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h3 className="text-[14px] font-semibold text-[var(--ink-primary)] leading-[20px]">
                      {track.titleEn}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Badge variant="neutral" className="text-[10px]">
                        {track.register === 'msa' ? 'MSA' : 'White Dialect'}
                      </Badge>
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {track.phrases.length} phrases
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Karaoke Stage (8 cols) */}
          <div className="lg:col-span-8">
            {activeTrack ? (
              <MelodicPlayer key={activeTrack.id} track={activeTrack} />
            ) : (
              <Panel padding="lg" className="text-center py-12">
                <p className="text-[14px] text-[var(--ink-secondary)]">
                  Create a melodic track to start listening in context.
                </p>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
