import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { dataStore } from '@/lib/supabase-store';
import { ArabicRegister, MelodicPhrase, MelodicTrack, Word } from '@/lib/types';

function cleanJsonOutput(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }
  return cleaned.trim();
}

function getStarterTracks(): MelodicTrack[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'melody_starter_hospitality',
      titleEn: 'Warm Welcoming & Morning Tea',
      titleAr: 'الضِّيَافَةُ وَشَايُ الصَّبَاحِ',
      theme: 'Hospitality & Welcoming',
      register: 'white_dialect',
      difficulty: 'beginner',
      situationSummary:
        'Stepping into a friend’s home where warm greetings, tea, and unhurried comfort flow naturally.',
      createdAt: now,
      phrases: [
        {
          id: 'phrase_hosp_1',
          arabic: 'أَهْلاً وَسَهْلاً فِيكْ، نَوَّرْتِ الْبَيْتَ كُلَّهْ!',
          transliteration: 'Ahlan wa sahlan fīk, nawwart il-bayt kulloh!',
          english: 'Welcome to you, you have lit up the whole house!',
          situation: 'Opening the front door to greet an arriving friend or guest',
          tone: 'Warm & joyful',
          wovenWords: ['بَيْت'],
          contextClues: [
            {
              arabic: 'ن-و-ر (نُور)',
              type: 'root',
              hint: 'From "light" — saying someone lit up the space means their presence brings joy.',
            },
            {
              arabic: 'تَفَضَّلْ',
              type: 'synonym',
              hint: 'Paired naturally when inviting someone inside to feel at home.',
            },
          ],
        },
        {
          id: 'phrase_hosp_2',
          arabic: 'الْبَيْتُ بَيْتَكْ، اِسْتَرِيحْ وَخُذْ رَاحَتَكْ.',
          transliteration: 'Il-bayt baytak, istarīḥ wa khudh rāḥatak.',
          english: 'Make yourself at home, rest and take your comfort.',
          situation: 'Offering the best seat in the living room right after greetings',
          tone: 'Gentle & reassuring',
          wovenWords: ['بَيْت'],
          contextClues: [
            {
              arabic: 'ر-و-ح (رَاحَة)',
              type: 'root',
              hint: 'Connects to ease, breath, and comfort — telling someone not to stand on formality.',
            },
            {
              arabic: 'عَلَى رَاحَتَكْ',
              type: 'expression',
              hint: 'Everyday rhythmic cadence used to put guests completely at ease.',
            },
          ],
        },
        {
          id: 'phrase_hosp_3',
          arabic: 'بِسْمِ الله، تَفَضَّلْ كُوبَ شَايٍ بِالنَّعْنَاعِ الطَّازَجِ.',
          transliteration: 'Bismillāh, tafaḍḍal kūba shāyin bin-na‘nā‘ iṭ-ṭāzaj.',
          english: 'In God’s name, please have a cup of tea with fresh mint.',
          situation: 'Pouring hot mint tea onto the tray and handing over the glass',
          tone: 'Gracious & inviting',
          wovenWords: ['شَاي'],
          contextClues: [
            {
              arabic: 'تَفَضَّلْ',
              type: 'nuance',
              hint: 'The universal polite gesture word whenever offering food, a seat, or passing something.',
            },
            {
              arabic: 'طَازَج / جَدِيد',
              type: 'synonym',
              hint: 'Describes herbs, bread, or fruit just picked or made.',
            },
          ],
        },
        {
          id: 'phrase_hosp_4',
          arabic: 'سَلِمَتْ يَدَاكْ، رِيحَةُ الشَّايِ تَفْتَحُ النَّفْسَ!',
          transliteration: 'Salimat yadāk, rīḥat ish-shāy taftaḥ in-nafs!',
          english: 'Bless your hands, the aroma of the tea lifts the spirit!',
          situation: 'Taking the first fragrant sip and praising the host',
          tone: 'Appreciative & expressive',
          wovenWords: ['شَاي'],
          contextClues: [
            {
              arabic: 'يَسْلَمُو / سَلِمَتْ يَدَاكْ',
              type: 'expression',
              hint: 'Heard constantly after meals or tea — literally wishing safety/blessing on the maker’s hands.',
            },
            {
              arabic: 'يَفْتَحُ النَّفْس',
              type: 'nuance',
              hint: 'Idiom for something so appetizing or pleasant that it awakens your appetite and mood.',
            },
          ],
        },
      ],
    },
    {
      id: 'melody_starter_calm_msa',
      titleEn: 'Calm Focus & Steady Steps',
      titleAr: 'الْهُدُوءُ وَالْخُطُوَاتُ الثَّابِتَةُ',
      theme: 'Mindfulness & Daily Reflection',
      register: 'msa',
      difficulty: 'beginner',
      situationSummary:
        'Flowing Modern Standard Arabic cadences for starting a calm, purposeful day.',
      createdAt: new Date(Date.now() - 60_000).toISOString(),
      phrases: [
        {
          id: 'phrase_msa_1',
          arabic: 'خُذْ نَفَساً عَمِيقاً، فَكُلُّ يَوْمٍ يَحْمِلُ بِدَايَةً جَدِيدَةً.',
          transliteration: 'Khudh nafasan ‘amīqan, fa-kullu yawmin yaḥmilu bidāyatan jadīdah.',
          english: 'Take a deep breath, for every day carries a new beginning.',
          situation: 'Pausing quietly in the morning before opening your notebook or work',
          tone: 'Reflective & serene',
          contextClues: [
            {
              arabic: 'ع-م-ق (عَمِيق)',
              type: 'root',
              hint: 'Signifies depth — used for breath, thought, or the sea.',
            },
            {
              arabic: 'بِدَايَة ↔ نِهَايَة',
              type: 'nuance',
              hint: 'Starting point versus ending — paired naturally with "jadīdah" (fresh/new).',
            },
          ],
        },
        {
          id: 'phrase_msa_2',
          arabic: 'لَا تَسْتَعْجِلْ، فَالسَّيْرُ بِهُدُوءٍ يَصِلُ بِكَ إِلَى الْهَدَفِ.',
          transliteration: 'Lā tasta‘jil, fas-sayru bi-hudū’in yaṣilu bika ilā al-hadaf.',
          english: 'Do not rush, for walking calmly brings you to the goal.',
          situation: 'Reminding yourself to absorb Arabic steadily without pressure',
          tone: 'Encouraging & rhythmic',
          contextClues: [
            {
              arabic: 'ع-ج-ل (عَجَلَة)',
              type: 'root',
              hint: 'Form X verb "tasta‘jil" means to ask for or force haste; "lā" negates it gently.',
            },
            {
              arabic: 'هَدَف / غَايَة',
              type: 'synonym',
              hint: 'Destination or aim you are moving toward.',
            },
          ],
        },
        {
          id: 'phrase_msa_3',
          arabic: 'تَكْرَارُ الْعِبَارَاتِ الْجَمِيلَةِ يَزْرَعُ اللُّغَةَ فِي الْقَلْبِ.',
          transliteration: 'Takrāru al-‘ibārāti al-jamīlati yazra‘u al-lughata fī al-qalb.',
          english: 'Repeating beautiful phrases plants the language in the heart.',
          situation: 'Listening to the rhythm of a phrase several times until it feels effortless',
          tone: 'Poetic & inspiring',
          contextClues: [
            {
              arabic: 'ز-ر-ع (يَزْرَعُ)',
              type: 'root',
              hint: 'Literally "to sow/plant a seed" — used metaphorically for nurturing memory.',
            },
            {
              arabic: 'عِبَارَة / جُمْلَة',
              type: 'synonym',
              hint: 'A whole meaningful expression rather than an isolated word.',
            },
          ],
        },
      ],
    },
  ];
}

function buildFallbackTrack(
  theme: string,
  register: ArabicRegister,
  difficulty: 'beginner' | 'intermediate' | 'advanced'
): MelodicTrack {
  const isMsa = register === 'msa';
  const now = new Date().toISOString();
  const id = `melody_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const phrases: MelodicPhrase[] = isMsa
    ? [
        {
          id: `${id}_p1`,
          arabic: 'فِي هَذَا الصَّبَاحِ الْهَادِئِ، نَسْتَمِعُ إِلَى إِيقَاعِ الْكَلِمَاتِ.',
          transliteration: 'Fī hādhā aṣ-ṣabāḥi al-hādi’, nastami‘u ilā īqā‘i al-kalimāt.',
          english: 'In this calm morning, we listen to the rhythm of the words.',
          situation: `Setting the scene for ${theme}`,
          tone: 'Calm & attentive',
          contextClues: [
            {
              arabic: 'س-م-ع (نَسْتَمِعُ)',
              type: 'root',
              hint: 'Attentive listening (distinct from merely hearing passively).',
            },
            {
              arabic: 'إِيقَاع / نَغْمَة',
              type: 'synonym',
              hint: 'Cadence, beat, or melodic flow.',
            },
          ],
        },
        {
          id: `${id}_p2`,
          arabic: 'عِنْدَمَا نَفْهَمُ السِّيَاقَ، تَصِيرُ الْعِبَارَةُ قَرِيبَةً مِنَّا.',
          transliteration: '‘Indamā nafhamu as-siyāq, taṣīru al-‘ibāratu qarībatan minnā.',
          english: 'When we understand the context, the phrase becomes close to us.',
          situation: 'Connecting a spoken expression to the moment it belongs to',
          tone: 'Clear & thoughtful',
          contextClues: [
            {
              arabic: 'س-و-ق (سِيَاق)',
              type: 'root',
              hint: 'Context — how surrounding words and situation guide the meaning.',
            },
            {
              arabic: 'قَرِيبَة ↔ بَعِيدَة',
              type: 'nuance',
              hint: 'Familiar and close to mind rather than distant.',
            },
          ],
        },
      ]
    : [
        {
          id: `${id}_p1`,
          arabic: 'يَلَّا نِسْمَعْ الْجُمْلَة مَرَّة تَانْيَة وَنْحِسّ بِمَعْنَاهَا.',
          transliteration: 'Yallā nisma‘ il-jumlah marrah tānyah wa nḥiss bi-ma‘nāhā.',
          english: 'Let us hear the sentence one more time and feel its meaning.',
          situation: `Exploring ${theme} in natural spoken flow`,
          tone: 'Friendly & encouraging',
          contextClues: [
            {
              arabic: 'يَلَّا',
              type: 'expression',
              hint: 'Rhythmic everyday opener meaning "come on / let’s go".',
            },
            {
              arabic: 'ح-س-س (نْحِسّ)',
              type: 'root',
              hint: 'To sense or feel intuitively in the moment.',
            },
          ],
        },
        {
          id: `${id}_p2`,
          arabic: 'شْوَيَّة شْوَيَّة، اللِّسَانْ يِتْعَوَّدْ عَلَى النَّغْمَة الطَّبِيعِيَّة.',
          transliteration: 'Shwayyah shwayyah, il-lisān yit‘awwad ‘alā in-naghmah iṭ-ṭabī‘iyyah.',
          english: 'Little by little, the tongue gets used to the natural melody.',
          situation: 'Noticing how repetition makes phrases roll off naturally',
          tone: 'Warm & unhurried',
          contextClues: [
            {
              arabic: 'شْوَيَّة شْوَيَّة',
              type: 'expression',
              hint: 'Doubled rhythmic phrase meaning "gradually / step by step".',
            },
            {
              arabic: 'ع-و-د (يِتْعَوَّدْ)',
              type: 'root',
              hint: 'From habit/return — becoming naturally accustomed to something.',
            },
          ],
        },
      ];

  return {
    id,
    titleEn: `${theme} (${isMsa ? 'MSA' : 'White Dialect'})`,
    titleAr: isMsa ? 'إِيقَاعُ الْعِبَارَاتِ الطَّبِيعِيَّةِ' : 'نَغْمَةُ الْحَدِيثِ الْيَوْمِيّ',
    theme,
    register,
    difficulty,
    situationSummary: `Rhythmic, context-first phrases for "${theme}".`,
    phrases,
    createdAt: now,
  };
}

function selectWordsToWeave(words: Word[]): Word[] {
  if (!words || words.length === 0) return [];
  const now = Date.now();
  const priorityWeight: Record<string, number> = {
    struggling: 0,
    learning: 1,
    new: 2,
    mastered: 3,
  };

  return [...words]
    .sort((a, b) => {
      const aDue = new Date(a.nextReviewDate).getTime() <= now ? 0 : 1;
      const bDue = new Date(b.nextReviewDate).getTime() <= now ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      const wa = priorityWeight[a.memoryStatus] ?? 2;
      const wb = priorityWeight[b.memoryStatus] ?? 2;
      return wa - wb;
    })
    .slice(0, 25);
}

// GET /api/melodies - Fetch saved melodic tracks (seeding starter tracks on first visit)
export async function GET() {
  try {
    let tracks = await dataStore.getMelodicTracks();
    if (tracks.length === 0) {
      const starters = getStarterTracks();
      for (const starter of starters) {
        await dataStore.saveMelodicTrack(starter);
      }
      tracks = starters;
    }
    return NextResponse.json({ tracks });
  } catch (error) {
    console.error('Error fetching melodic tracks:', error);
    return NextResponse.json({ tracks: getStarterTracks() });
  }
}

// POST /api/melodies - Generate a new contextual melodic track with vocabulary weaving
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const theme = typeof body.theme === 'string' && body.theme.trim() ? body.theme.trim() : 'Hospitality & Welcoming';
    const customPrompt = typeof body.customPrompt === 'string' ? body.customPrompt.trim() : '';
    const register: ArabicRegister = body.register === 'msa' ? 'msa' : 'white_dialect';
    const difficulty: 'beginner' | 'intermediate' | 'advanced' =
      body.difficulty === 'intermediate' || body.difficulty === 'advanced' ? body.difficulty : 'beginner';
    const phraseCount = Math.min(8, Math.max(3, Number(body.phraseCount || 5)));
    const includeKnownWords = body.includeKnownWords !== false;

    const scenario = customPrompt || theme;

    let candidateWordsText = '';
    if (includeKnownWords) {
      const allWords = await dataStore.getWords();
      const prioritized = selectWordsToWeave(allWords);
      if (prioritized.length > 0) {
        candidateWordsText = prioritized
          .map((w) => `${w.arabic} (${w.english}${w.root ? `, root ${w.root}` : ''})`)
          .join('; ');
      }
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    let track: MelodicTrack | null = null;

    if (apiKey && apiKey.trim() !== '') {
      const ai = new GoogleGenAI({ apiKey });
      const registerGuidance =
        register === 'msa'
          ? 'Modern Standard Arabic (الفُصْحَى الْمُعَاصِرَة) — crisp, lyrical, rhythmic, modern educated Arabic with full tashkeel/harakat.'
          : 'White Dialect / Educated Spoken Arabic (اللَّهْجَة الْبَيْضَاء) — warm, musical, authentic everyday spoken Arabic across the Arab world, with full tashkeel/harakat showing exact spoken vowels.';

      const prompt = `You are a master Arabic language coach who teaches through MELODIC PHRASING and REAL-LIFE CONTEXT rather than isolated word memorization.

TASK:
Create a cohesive melodic phrase track of ${phraseCount} rhythmic, natural Arabic phrases around this scenario:
- Scenario / Theme: "${scenario}"
- Register: ${registerGuidance}
- Difficulty: "${difficulty}"

${
  includeKnownWords && candidateWordsText
    ? `VOCABULARY WEAVING (IMPORTANT):
Here are words from the learner's active Library / SRS review queue:
[${candidateWordsText}]
Naturally weave 2 to 5 of these words ONLY if they genuinely fit "${scenario}". Never force unrelated words. List any woven Arabic words in each phrase's "wovenWords" array.`
    : ''
}

PEDAGOGY RULES (CONTEXT BEFORE TRANSLATION):
1. Every Arabic phrase must have FULL TASHKEEL / HARAKAT and natural conversational cadence (6 to 14 words per phrase, pleasant to listen to on loop).
2. Each phrase MUST include:
   - "situation": the exact vivid real-life moment when a native speaker says this.
   - "tone": the emotional coloring (e.g., "Warm & reassuring", "Playfully surprised").
   - "contextClues": 2 to 3 clues that help the learner deduce meaning WITHOUT giving away a flat English translation upfront:
     * type "root": show the 3-letter Arabic root and its imagery
     * type "synonym": show a related Arabic word/opposite
     * type "expression" or "nuance": explain the cultural gesture or emotional nuance
3. Include accurate phonetic "transliteration" and natural "english" translation (the UI hides English until tapped).
4. Return VALID JSON ONLY (no markdown fences):

{
  "titleEn": "Short evocative English title",
  "titleAr": "عُنْوَانٌ عَرَبِيٌّ مَشْكُولٌ",
  "situationSummary": "1-sentence overview of the scene and mood",
  "phrases": [
    {
      "arabic": "الْعِبَارَةُ بِالتَّشْكِيلِ الْكَامِلِ",
      "transliteration": "Phonetic transliteration",
      "english": "Natural English meaning",
      "situation": "Exact moment this is spoken",
      "tone": "Emotional tone",
      "wovenWords": ["كَلِمَة"],
      "contextClues": [
        { "arabic": "ج-ذ-ر", "type": "root", "hint": "Contextual imagery clue without giving a direct dictionary translation" }
      ]
    }
  ]
}`;

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.75,
          },
        });

        const parsed = JSON.parse(cleanJsonOutput(response.text || '{}')) as {
          titleEn?: string;
          titleAr?: string;
          situationSummary?: string;
          phrases?: Array<{
            arabic?: unknown;
            transliteration?: unknown;
            english?: unknown;
            situation?: unknown;
            tone?: unknown;
            wovenWords?: unknown[];
            contextClues?: Array<{ arabic?: unknown; type?: unknown; hint?: unknown }>;
          }>;
        };
        if (Array.isArray(parsed.phrases) && parsed.phrases.length > 0) {
          const trackId = `melody_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          track = {
            id: trackId,
            titleEn: parsed.titleEn || theme,
            titleAr: parsed.titleAr || 'إِيقَاعُ الْعِبَارَاتِ',
            theme: scenario,
            register,
            difficulty,
            situationSummary: parsed.situationSummary || `Rhythmic phrases for ${scenario}.`,
            createdAt: new Date().toISOString(),
            phrases: parsed.phrases.map((p, idx) => ({
              id: `${trackId}_p${idx}`,
              arabic: String(p.arabic || '').trim(),
              transliteration: String(p.transliteration || '').trim(),
              english: String(p.english || '').trim(),
              situation: String(p.situation || scenario).trim(),
              tone: String(p.tone || 'Natural').trim(),
              wovenWords: Array.isArray(p.wovenWords) ? p.wovenWords.map(String) : [],
              contextClues: Array.isArray(p.contextClues)
                ? p.contextClues.map((c) => {
                    const clueType = String(c.type || '');
                    const validType: 'root' | 'synonym' | 'expression' | 'nuance' =
                      clueType === 'root' || clueType === 'synonym' || clueType === 'expression' || clueType === 'nuance'
                        ? clueType
                        : 'nuance';
                    return {
                      arabic: String(c.arabic || '').trim(),
                      type: validType,
                      hint: String(c.hint || '').trim(),
                    };
                  })
                : [],
            })),
          };
        }
      } catch (aiError) {
        console.warn('[api/melodies] Gemini generation failed, using fallback:', aiError);
      }
    }

    if (!track) {
      track = buildFallbackTrack(scenario, register, difficulty);
    }

    const saved = await dataStore.saveMelodicTrack(track);
    return NextResponse.json({ success: true, track: saved });
  } catch (error: unknown) {
    console.error('Error generating melodic track:', error);
    const message = error instanceof Error ? error.message : 'Failed to generate melodic track';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/melodies?id=... - Delete a saved melodic track
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing track id parameter' }, { status: 400 });
    }
    await dataStore.deleteMelodicTrack(id);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: unknown) {
    console.error('Error deleting melodic track:', error);
    const message = error instanceof Error ? error.message : 'Failed to delete melodic track';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
