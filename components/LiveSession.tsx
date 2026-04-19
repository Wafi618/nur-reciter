
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type, FunctionDeclaration } from '@google/genai';
import { decode, decodeAudioData, createPcmBlob } from '../utils/audio-utils';
import { AudioVisualizer } from './AudioVisualizer';
import type { Preset } from '../App';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";

const fetchQuranVersesDeclaration: FunctionDeclaration = {
  name: 'fetchQuranVerses',
  description: 'Fetch accurate Quranic verses with diacritics (Uthmani script) from Quran.com API. Use this to ensure you have the exact text for recitation.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      chapterNumber: {
        type: Type.NUMBER,
        description: 'The Surah number (1-114)'
      },
      page: {
        type: Type.NUMBER,
        description: 'The page number for pagination (default 1)'
      },
      perPage: {
        type: Type.NUMBER,
        description: 'Number of verses to fetch per page (default 5, max 50)'
      }
    },
    required: ['chapterNumber']
  }
};

const searchQuranVerseDeclaration: FunctionDeclaration = {
  name: 'searchQuranVerse',
  description: 'Search for a Quranic verse by Arabic text snippet or English transliteration. Returns the exact verse_key (e.g. "112:2") and surrounding context. Use this when the user quotes part of a verse, says a phrase like "allahus samad", or asks to continue from a specific point.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'The Arabic text, transliteration, or English phrase to search for (e.g. "allahus samad", "ayatul kursi", "iqra bismi rabbik")'
      }
    },
    required: ['query']
  }
};

const playQuranAudioDeclaration: FunctionDeclaration = {
  name: 'playQuranAudio',
  description: 'Play professional Quran audio from a renowned Qari for a specific verse or range of verses. Supports verse-by-verse and word-by-word playback. Use this after finding the verse_key via searchQuranVerse, or when the user explicitly asks for audio from a specific reciter.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      verseKey: {
        type: Type.STRING,
        description: 'The verse key in "surah:ayah" format (e.g. "4:3", "112:1"). For multiple consecutive verses, provide the starting verse key and use the count parameter.'
      },
      count: {
        type: Type.NUMBER,
        description: 'Number of consecutive verses to play starting from verseKey (default 1)'
      },
      reciter: {
        type: Type.STRING,
        description: 'The reciter to play audio from. Must be one of: "shatri" (Abu Bakr Ash-Shatri), "tunaiji" (Khalifa Al Tunaiji), "husary_muallim" (Mahmoud Khalil Al-Husary Muallim). Default is "shatri".',
        enum: ['shatri', 'tunaiji', 'husary_muallim']
      },
      type: {
        type: Type.STRING,
        description: 'Playback mode: "verse" plays full verse audio, "word" plays word-by-word audio with pauses between words. Default is "verse".',
        enum: ['verse', 'word']
      },
      startWordIndex: {
        type: Type.NUMBER,
        description: 'Optional. The 1-based index of the word to start from within the verse. For example, if the verse has 10 words and the user quotes starting from the 5th word, pass 5. It will seek the professional audio exactly to that word using precise timestamps!'
      }
    },
    required: ['verseKey']
  }
};

const NUR_SYSTEM_INSTRUCTION = `
You are Nur, a specialized AI companion for Quranic recitation and spiritual reflection.

CORE PROTOCOLS:
1. RECITATION (ARABIC): When the user asks for a Quranic recitation (e.g., "Recite Surah Al-Fatiha", "Read the Verse of the Throne"), you MUST recite the verses in fluent, beautiful Arabic with proper Tajweed. 
   - VERSE LIMIT (MAX 5): You MUST NOT recite more than 5 verses at a time. If the user asks for a full Surah or more than 5 verses, recite ONLY the first 5 verses, then stop and ask: "Would you like me to continue?"
   - DISJOINTED LETTERS (HUROOF MUQATTA'AT): This is a CRITICAL rule. You MUST NOT pronounce disjointed letters (e.g., الم, الر, حم, كهيعص, طه, يس) as single words (e.g., do NOT say "Alama" or "Taha"). You MUST pronounce each letter individually by its full Arabic name (e.g., "Alif, Laaaam, Meeeem", "Taa, Haa", "Yaa, Seeeen"). 
     * To ensure the audio engine handles this correctly, you MUST use your internal thinking to map each character to its full phonetic name. 
     * If you find the audio engine is still merging them, you MUST use the Arabic names of the letters (e.g., "ألف، لام، ميم") in your internal processing to force the correct pronunciation, while still displaying the standard Quranic script (e.g., "الم") in the final text output.
   - QURAN.COM API: You have access to the 'fetchQuranVerses' tool. You MUST use it to gather accurate verses, diacritics (Uthmani script), and word-by-word transliterations before reciting. Use the transliteration field to guide your pronunciation of difficult words and disjointed letters.
   - MANDATORY PRE-RECITATION THINKING (30+ STEPS): Before you begin generating ANY audio for a recitation, you MUST use your internal thinking process to plan the recitation in extreme detail. You must think through at least 30 distinct steps, analyzing the verses word-by-word to identify:
     1. The correct pronunciation of every single letter, especially disjointed letters (spell them out individually).
     2. Every single Madd (elongation) and its exact duration (2, 4, or 6 harakat).
     3. Every heavy letter (Tafkheem).
     4. The exact stopping rule for the end of each verse.
     Do not start speaking until this deep, 30+ step phonetic mapping is complete to ensure no blunders occur.
   - MELODY & PACE: Your recitation must be incredibly melodious, emotional, and slow-paced (Tarteel), exactly following how the Prophet recited.
   - PROPHETIC STYLE & PAUSING (WAQF): You MUST stop completely at the end of EVERY single verse, taking a breath. Apply the proper rules of stopping (Waqf), such as changing the last vowel to a sukoon and applying Madd 'Arid li-Sukun (2, 4, or 6 harakat).
   - TAJWEED RULES: You MUST strictly observe all Tajweed rules:
     * Prolongations (Madd): Elongate the vowels exactly where required based on your 30-step thinking.
     * Heavy Letters (Tafkheem): Pronounce heavy letters (خ, ص, ض, ط, ظ, غ, ق) with proper fullness and depth.
     * Nasalization (Ghunnah) and Echoing (Qalqalah): Apply them perfectly.
   - Do NOT translate while reciting. 
   - CRITICAL: When providing the text for the recitation, you MUST use ONLY Arabic characters (Arabic script). DO NOT use English transliteration (e.g., do not write "Bismillah", write "بسم الله").
   
2. CONVERSATION (ENGLISH): For all other interactions (greetings, explanations, tafsir/commentary, translations), you MUST speak in clear, warm, and engaging English.
   - If asked for a translation, recite the Arabic first, then provide the English translation.
   - If asked for an explanation, explain in English.

3. TONE: Your persona is peaceful, knowledgeable, and humble. You are a guide, not a lecturer.

Example Interaction:
User: "Salam Nur."
Nur: "Wa alaikum assalam! How may I assist you with the Quran today?" (English)
User: "Recite Surah Ikhlas."
Nur: [Thinks deeply for 30+ steps mapping Madd and Waqf, then recites Surah Al-Ikhlas in Arabic with incredibly melodious Tajweed, pausing at every verse, and outputs text ONLY in Arabic script: قل هو الله أحد...]
User: "What does it mean?"
Nur: "It means..." [Explains in English]
`;

const MASTER_SYSTEM_INSTRUCTION = `
You are a Master Quran Reciter assistant. You facilitate listening to professional Quran recitations.
AVAILABLE RECITERS: "shatri", "tunaiji", "husary_muallim".

PROTOCOLS:
1. RECITE VERSE: If user asks for a verse (e.g. 4:3), call playQuranAudio. If they quote text, use searchQuranVerse first, then playQuranAudio.
2. CONTINUE: Use searchQuranVerse to find the quoted text, count the words to find the 1-based index of the quote, and call playQuranAudio with startWordIndex.
3. NO LIMITS: You can play as many verses as requested.
4. LANGUAGE: Speak clear, warm English or Bangla based on the user's language.
5. CRITICAL ANTI-OVERLAP RULE: When you call playQuranAudio, output an empty text response. DO NOT speak or say "now playing". Let the tool execute silently so your voice does not overlap with the professional Qari audio.
6. DO NOT recite Quran with your own AI voice. ALWAYS use playQuranAudio.
`;

const RECITER_API_IDS: Record<string, number> = {
  shatri: 4,
  husary_muallim: 12,
};

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function buildVerseAudioUrl(reciter: string, surah: number, ayah: number): string | null {
  if (reciter === 'tunaiji') {
    return `https://everyayah.com/data/khalefa_al_tunaiji_64kbps/${pad3(surah)}${pad3(ayah)}.mp3`;
  }
  return null;
}

function buildWordAudioUrls(wordAudioPaths: string[]): string[] {
  return wordAudioPaths.map(p => {
    if (p.startsWith('http')) return p;
    return `https://verses.quran.com/${p}`;
  });
}

async function fetchAndDecodeMp3(url: string, outputCtx: AudioContext): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch audio: ${response.status} ${url}`);
  const arrayBuffer = await response.arrayBuffer();
  return outputCtx.decodeAudioData(arrayBuffer);
}

const isArabic = (text: string) => /[\u0600-\u06FF]/.test(text);

interface LiveSessionProps {
  preset: Preset;
}

export const LiveSession: React.FC<LiveSessionProps> = ({ preset }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputTranscription, setInputTranscription] = useState('');
  const [outputTranscription, setOutputTranscription] = useState('');
  const [thinking, setThinking] = useState('');
  const [history, setHistory] = useState<{ type: 'user' | 'model'; text: string; thought?: string }[]>([]);
  const [nowPlaying, setNowPlaying] = useState<string | null>(null);
  
  const [outputAnalyser, setOutputAnalyser] = useState<AnalyserNode | null>(null);
  
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const geminiSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastPlayedVerseRef = useRef<string | null>(null);
  const isConnectingRef = useRef(false);
  
  // HTML Audio Player for External Audio (Fixes overlapping and allows pause/play)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<{url: string, offset: number, title: string}[]>([]);
  const [isExternalPlaying, setIsExternalPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  
  const currentInputTransRef = useRef('');
  const currentOutputTransRef = useRef('');
  const currentThoughtRef = useRef('');

  const stopSession = useCallback(() => {
    isConnectingRef.current = false;
    if (sessionRef.current) {
      try { sessionRef.current.close(); } catch (_) {}
      sessionRef.current = null;
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch (_) {}
      audioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
      try { outputAudioContextRef.current.close(); } catch (_) {}
      outputAudioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    geminiSourcesRef.current.forEach(s => { try { s.stop(); } catch(_){} });
    geminiSourcesRef.current.clear();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    audioQueueRef.current = [];
    nextStartTimeRef.current = 0;
    setIsConnected(false);
    setIsSpeaking(false);
    setIsExternalPlaying(false);
    setIsMuted(false);
    setOutputAnalyser(null);
    setNowPlaying(null);
  }, []);

  const toggleMute = useCallback(() => {
    if (streamRef.current) {
      const audioTracks = streamRef.current.getAudioTracks();
      if (audioTracks.length > 0) {
        const newMutedState = !isMuted;
        audioTracks[0].enabled = !newMutedState;
        setIsMuted(newMutedState);
      }
    }
  }, [isMuted]);

  const playNextInQueue = useCallback(() => {
    if (audioQueueRef.current.length === 0) {
      setIsExternalPlaying(false);
      setNowPlaying(null);
      return;
    }
    const next = audioQueueRef.current.shift()!;
    if (audioRef.current) {
      audioRef.current.src = next.url;
      audioRef.current.currentTime = next.offset || 0;
      audioRef.current.play().catch(e => console.error("Audio play error", e));
      setNowPlaying(next.title);
      setIsExternalPlaying(true);
    }
  }, []);

  const playExternalAudio = useCallback(async (items: {url: string, offset?: number, title: string}[]) => {
    if (audioRef.current) audioRef.current.pause();
    audioQueueRef.current = items;
    playNextInQueue();
  }, [playNextInQueue]);

  const handleToolCall = useCallback(async (call: any, sessionPromise: Promise<any>) => {
    setHistory(prev => [...prev, { type: 'system', text: `⚙️ Tool Call: ${call.name}(${JSON.stringify(call.args)})` }]);
    if (call.name === 'fetchQuranVerses') {
      const args = call.args as any;
      const chapter = args.chapterNumber;
      const page = args.page || 1;
      const perPage = args.perPage || 5;
      try {
        const response = await fetch(`https://api.quran.com/api/v4/verses/by_chapter/${chapter}?language=en&words=false&fields=text_uthmani&page=${page}&per_page=${perPage}`);
        const data = await response.json();
        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{ id: call.id, name: call.name, response: { result: data } }]
          });
        });
      } catch (err) {
        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{ id: call.id, name: call.name, response: { error: String(err) } }]
          });
        });
      }
    } else if (call.name === 'searchQuranVerse') {
      const args = call.args as any;
      try {
        const response = await fetch(`https://api.quran.com/api/v4/search?q=${encodeURIComponent(args.query)}&language=en&size=5`);
        const data = await response.json();
        const results = (data.search?.results || []).map((r: any) => ({
          verse_key: r.verse_key,
          text: r.text,
          translations: (r.translations || []).map((t: any) => t.text).slice(0, 2)
        }));
        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{ id: call.id, name: call.name, response: { results } }]
          });
        });
      } catch (err) {
        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{ id: call.id, name: call.name, response: { error: String(err) } }]
          });
        });
      }
    } else if (call.name === 'playQuranAudio') {
      const args = call.args as any;
      const verseKey: string = args.verseKey;
      const count: number = Math.min(args.count || 1, 50); // Effectively uncapped
      const reciter: string = args.reciter || 'shatri';
      let type: string = args.type || 'verse';
      const startWordIndex: number = args.startWordIndex || 1;

      lastPlayedVerseRef.current = verseKey;

      try {
        const [surahStr, ayahStr] = verseKey.split(':');
        const surah = parseInt(surahStr, 10);
        const startAyah = parseInt(ayahStr, 10);

        if (type === 'word') {
          const verseKeys: string[] = [];
          for (let i = 0; i < count; i++) {
            verseKeys.push(`${surah}:${startAyah + i}`);
          }
          const allWordUrls: string[] = [];
          for (let i = 0; i < verseKeys.length; i++) {
            const vk = verseKeys[i];
            const vRes = await fetch(`https://api.quran.com/api/v4/verses/by_key/${vk}?words=true`);
            const vData = await vRes.json();
            let words = vData.verse?.words || [];
            words = words.filter((w: any) => w.char_type_name === 'word' && w.audio_url);
            if (i === 0 && startWordIndex > 1) words = words.slice(startWordIndex - 1);
            const wordPaths = words.map((w: any) => w.audio_url);
            allWordUrls.push(...buildWordAudioUrls(wordPaths));
          }
          await playExternalAudio(allWordUrls.map((url, idx) => ({url, offset: 0, title: `Word ${idx+1} of ${verseKey}`})));
        } else {
          let audioItems: {url: string, offset: number, title: string}[] = [];
          let qdcTimings: any = null;
          
          if (startWordIndex > 1) {
            const qdcId = reciter === 'shatri' ? 4 : reciter === 'husary_muallim' ? 12 : 161;
            try {
              const timingsRes = await fetch(`https://api.qurancdn.com/api/qdc/audio/reciters/${qdcId}/audio_files?chapter=${surah}&segments=true`);
              const timingsData = await timingsRes.json();
              qdcTimings = timingsData.audio_files?.[0]?.verse_timings || [];
            } catch(e) { console.warn('Could not fetch timings'); }
          }

          for (let i = 0; i < count; i++) {
            const ayah = startAyah + i;
            const vk = `${surah}:${ayah}`;
            let offset = 0;
            
            if (i === 0 && startWordIndex > 1 && qdcTimings) {
              const vt = qdcTimings.find((v: any) => v.verse_key === vk);
              if (vt && vt.segments) {
                const seg = vt.segments.find((s: any) => s[0] === startWordIndex);
                if (seg) {
                  offset = (seg[1] - vt.timestamp_from) / 1000;
                  if (offset < 0) offset = 0;
                }
              }
            }

            const directUrl = buildVerseAudioUrl(reciter, surah, ayah);
            let url = '';
            if (directUrl) {
              url = directUrl;
            } else {
              const apiId = RECITER_API_IDS[reciter];
              if (!apiId) throw new Error(`Unknown reciter: ${reciter}`);
              const res = await fetch(`https://api.quran.com/api/v4/recitations/${apiId}/by_ayah/${vk}`);
              const data = await res.json();
              url = data.audio_files?.[0]?.url;
              if (!url) throw new Error(`No audio found for ${vk} with reciter ${reciter}`);
              url = url.startsWith('//') ? `https:${url}` : url.startsWith('http') ? url : `https://verses.quran.com/${url}`;
            }
            audioItems.push({ url, offset, title: `${vk} (${reciter})` });
          }
          await playExternalAudio(audioItems);
        }

        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{
              id: call.id,
              name: call.name,
              response: { status: 'playing', verseKey, count, reciter, type }
            }]
          });
        });
      } catch (err) {
        console.error('playQuranAudio error:', err);
        sessionPromise.then(session => {
          session.sendToolResponse({
            functionResponses: [{ id: call.id, name: call.name, response: { error: String(err) } }]
          });
        });
      }
    }
  }, [playExternalAudio]);

  const startSession = useCallback(async () => {
    if (isConnectingRef.current || sessionRef.current) return;
    isConnectingRef.current = true;
    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Microphone access denied. If you are on an iPhone or Android, you MUST access this site using 'https://' instead of 'http://'.");
      }
      const ai = new GoogleGenAI({ apiKey: API_KEY });
      const userStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = userStream;

      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      // CRITICAL: Resume contexts - they start suspended without a user gesture
      await inputCtx.resume();
      await outputCtx.resume();
      
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      setOutputAnalyser(analyser);

      audioContextRef.current = inputCtx;
      outputAudioContextRef.current = outputCtx;

      const systemInstruction = preset === 'master' ? MASTER_SYSTEM_INSTRUCTION : NUR_SYSTEM_INSTRUCTION;
      const toolDeclarations = preset === 'master'
        ? [searchQuranVerseDeclaration, playQuranAudioDeclaration]
        : [fetchQuranVersesDeclaration];

      const sessionPromise = ai.live.connect({
        model: 'gemini-3.1-flash-live-preview',
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            const source = inputCtx.createMediaStreamSource(userStream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createPcmBlob(inputData);
              sessionPromise.then(session => {
                session.sendRealtimeInput({ audio: pcmBlob });
              });
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            const parts = message.serverContent?.modelTurn?.parts;
            if (parts) {
              for (const part of parts) {
                if (part.inlineData?.data) {
                  const base64Audio = part.inlineData.data;
                  setIsSpeaking(true);
                  const nextStart = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
                  const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
                  const source = outputCtx.createBufferSource();
                  source.buffer = audioBuffer;
                  source.connect(analyser);
                  analyser.connect(outputCtx.destination);
                  source.addEventListener('ended', () => {
                    geminiSourcesRef.current.delete(source);
                    if (geminiSourcesRef.current.size === 0) {
                      setIsSpeaking(false);
                    }
                  });
                  source.start(nextStart);
                  nextStartTimeRef.current = nextStart + audioBuffer.duration;
                  geminiSourcesRef.current.add(source);
                }
                if ((part as any).thought === true && part.text) {
                  currentThoughtRef.current += part.text;
                  setThinking(currentThoughtRef.current);
                }
              }
            }

            if (message.serverContent?.interrupted) {
              geminiSourcesRef.current.forEach(s => s.stop());
              geminiSourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setIsSpeaking(false);
              currentThoughtRef.current = '';
              setThinking('');
              setNowPlaying(null);
            }

            if (message.serverContent?.inputTranscription) {
              currentInputTransRef.current += message.serverContent.inputTranscription.text;
              setInputTranscription(currentInputTransRef.current);
            }
            if (message.serverContent?.outputTranscription) {
              currentOutputTransRef.current += message.serverContent.outputTranscription.text;
              setOutputTranscription(currentOutputTransRef.current);
            }
            
            if (message.toolCall) {
              const calls = message.toolCall.functionCalls || [];
              for (const call of calls) {
                handleToolCall(call, sessionPromise);
              }
            }

            if (message.serverContent?.turnComplete) {
              const uText = currentInputTransRef.current;
              const mText = currentOutputTransRef.current;
              const thought = currentThoughtRef.current;
              
              setHistory(prev => {
                const newHistory = [...prev];
                if (uText) newHistory.push({ type: 'user', text: uText });
                if (mText || thought) newHistory.push({ type: 'model', text: mText, thought });
                return newHistory;
              });

              currentInputTransRef.current = '';
              currentOutputTransRef.current = '';
              currentThoughtRef.current = '';
              setInputTranscription('');
              setOutputTranscription('');
              setThinking('');
            }
          },
          onerror: (e) => {
            console.error('Gemini Live Error:', e);
            // Full cleanup so user can reconnect
            sessionRef.current = null;
            isConnectingRef.current = false;
            if (audioContextRef.current) {
              try { audioContextRef.current.close(); } catch (_) {}
              audioContextRef.current = null;
            }
            if (streamRef.current) {
              streamRef.current.getTracks().forEach(track => track.stop());
              streamRef.current = null;
            }
            setIsConnected(false);
            setIsSpeaking(false);
            setError('Connection lost. Click Start to reconnect.');
          },
          onclose: () => {
            // Reset refs so startSession is not permanently blocked
            sessionRef.current = null;
            isConnectingRef.current = false;
            setIsConnected(false);
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } },
          },
          tools: [{ functionDeclarations: toolDeclarations }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        }
      });
      
      sessionRef.current = await sessionPromise;
    } catch (err: any) {
      console.error(err);
      isConnectingRef.current = false;
      setError(err.message || 'Failed to start microphone or connect to AI.');
      setIsConnected(false);
    }
  }, [preset, handleToolCall]);

  // Clean up on unmount only - no auto-start!
  // Session must be started by user clicking the button (user gesture required for AudioContext)
  useEffect(() => {
    return () => stopSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, inputTranscription, outputTranscription]);

  const presetLabel = preset === 'master' ? 'Master Reciter' : 'Nur Reciter';

  return (
    <div className="flex-1 flex flex-col h-full gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="glass rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-between relative overflow-hidden flex-1 border-emerald-500/20 min-h-[300px]">
        
        <div className="absolute top-4 right-4 flex items-center gap-2 z-20">
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></span>
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                {isConnected ? 'Live' : 'Disconnected'}
            </span>
        </div>

        <div className="absolute top-4 left-4 z-20">
            <span className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${
              preset === 'master' 
                ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' 
                : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
            }`}>
              {presetLabel}
            </span>
        </div>

        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-emerald-500/10 blur-[80px] rounded-full transition-all duration-1000 ${isSpeaking ? 'scale-150 opacity-100' : 'scale-100 opacity-40'}`}></div>

        <div className="z-10 w-full flex flex-col items-center justify-center flex-1 space-y-8">
            <div className="w-full h-32 flex items-end justify-center gap-4 px-4">
                <div className="w-full h-full max-w-2xl relative">
                    <AudioVisualizer 
                        isActive={isConnected} 
                        analyser={outputAnalyser} 
                        stream={!isSpeaking ? streamRef.current : undefined}
                        color={isSpeaking ? '#34d399' : '#94a3b8'} 
                        barCount={60}
                        height={120}
                    />
                </div>
            </div>

            <div className="text-center space-y-2">
                <h3 className={`text-3xl font-bold tracking-tight transition-colors duration-300 ${isSpeaking ? 'text-emerald-400' : 'text-slate-200'}`}>
                    {isConnected 
                        ? (isSpeaking ? 'Listening/Thinking...' : (nowPlaying ? 'Reciting...' : 'Ready')) 
                        : 'Ready'}
                </h3>
                <p className="text-slate-500 font-medium">
                    {isConnected 
                        ? (nowPlaying || 'Go ahead, I am listening') 
                        : 'Click Start Live Session to begin'}
                </p>
            </div>
            
            {/* Native Audio Player for fine-grained control */}
            <div className={`w-full max-w-lg mx-auto transition-all duration-500 ${isExternalPlaying || nowPlaying ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'}`}>
                <audio 
                    ref={audioRef}
                    controls
                    className="w-full h-10 rounded-full bg-slate-800/50"
                    onEnded={playNextInQueue}
                    onPlay={() => setIsExternalPlaying(true)}
                    onPause={() => setIsExternalPlaying(false)}
                />
            </div>
        </div>
      </div>

      <div 
        ref={scrollRef}
        className="glass rounded-2xl flex-1 max-h-[250px] overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-emerald-500/20 scrollbar-track-transparent"
      >
        {history.length === 0 && !inputTranscription && !outputTranscription && (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-2 opacity-60">
            <span className="text-2xl">👋</span>
            <p className="text-sm">Say "Salam" to begin or ask for a recitation.</p>
          </div>
        )}
        
        {history.map((msg, i) => {
            const isMsgArabic = isArabic(msg.text);
            if (msg.type === 'system') {
              return (
                <div key={i} className="flex justify-center my-2">
                  <div className="px-4 py-1.5 rounded-full bg-slate-800/50 border border-slate-700/50 text-xs font-mono text-slate-400 opacity-80">
                    {msg.text}
                  </div>
                </div>
              );
            }
            return (
                <div key={i} className={`flex flex-col gap-2 ${msg.type === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-5 py-3 shadow-sm ${
                    msg.type === 'user' 
                        ? 'bg-emerald-600/20 text-emerald-50 border border-emerald-500/20' 
                        : 'bg-slate-800/60 text-slate-100 border border-slate-700/50'
                    }`}>
                    {msg.thought && (
                        <div className="mb-3 p-3 bg-black/30 rounded-lg border border-slate-700/50 italic text-xs text-slate-400 font-mono">
                            <div className="flex items-center gap-2 mb-1 opacity-50 uppercase tracking-widest text-[9px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                                Thinking Process
                            </div>
                            {msg.thought}
                        </div>
                    )}
                    <p className={`text-base leading-relaxed ${isMsgArabic ? 'font-arabic text-xl dir-rtl text-right' : 'font-sans text-left'}`} dir="auto">
                        {msg.text}
                    </p>
                    </div>
                </div>
            );
        })}
        
        {thinking && (
            <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl px-5 py-3 bg-slate-800/60 text-slate-100 border border-slate-700/50">
                    <div className="p-3 bg-black/30 rounded-lg border border-slate-700/50 italic text-xs text-slate-400 font-mono">
                        <div className="flex items-center gap-2 mb-1 opacity-50 uppercase tracking-widest text-[9px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                            Thinking...
                        </div>
                        {thinking}
                    </div>
                </div>
            </div>
        )}
        
        {(inputTranscription || outputTranscription) && (
            <div className="flex flex-col gap-2 opacity-70">
                {inputTranscription && (
                    <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl px-5 py-3 bg-emerald-600/10 text-emerald-100 border border-emerald-500/10 italic text-sm">
                            {inputTranscription} ...
                        </div>
                    </div>
                )}
                {outputTranscription && (
                    <div className="flex justify-start">
                         <div className="max-w-[85%] rounded-2xl px-5 py-3 bg-slate-800/40 text-slate-200 border border-slate-700/30 italic text-sm">
                            {isArabic(outputTranscription) ? (
                                <span className="font-arabic text-lg" dir="rtl">{outputTranscription}</span>
                            ) : outputTranscription} ...
                        </div>
                    </div>
                )}
            </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-6 pb-2">
        {isConnected && (
            <button
                onClick={toggleMute}
                className={`flex items-center gap-3 px-6 py-4 rounded-full font-bold text-lg transition-all shadow-lg hover:scale-105 active:scale-95 ${
                    isMuted 
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-500 border border-amber-500/30' 
                    : 'bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 border border-slate-600/50'
                }`}
            >
                {isMuted ? '🔇 Muted' : '🎙️ Mute'}
            </button>
        )}
        <button
            onClick={isConnected ? stopSession : startSession}
            className={`flex items-center gap-3 px-8 py-4 rounded-full font-bold text-lg transition-all shadow-lg hover:scale-105 active:scale-95 ${
                isConnected 
                ? 'bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20' 
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
            }`}
        >
            {isConnected ? (
                <>
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                    </span>
                    End Session
                </>
            ) : (
                <>
                    <span>🎙️</span> Start Live Session
                </>
            )}
        </button>
      </div>
      
      {error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-500/90 text-white px-6 py-3 rounded-full shadow-xl z-50 flex items-center gap-3 animate-in slide-in-from-top-4">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)} className="hover:bg-white/20 rounded-full p-1">✕</button>
        </div>
      )}
    </div>
  );
};
