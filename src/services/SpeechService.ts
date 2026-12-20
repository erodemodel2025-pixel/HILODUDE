import type { Viseme } from '@/src/types';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return typeof window !== 'undefined' && getSpeechCtor() !== null;
}

export function pickVisemeFromChar(ch: string): Viseme {
  const c = ch.toLowerCase();
  if ('mbp'.includes(c)) return 'mbp';
  if ('fv'.includes(c)) return 'fv';
  if ('oau'.includes(c)) return 'oo';
  if ('ei'.includes(c)) return 'ee';
  if ('a'.includes(c)) return 'aa';
  return 'closed';
}

class SpeechServiceImpl {
  private recognition: SpeechRecognitionInstance | null = null;
  private visemeTimer = 0;
  private listening = false;
  private shouldKeepListening = false;

  speak(
    text: string,
    opts: {
      pitch?: number;
      rate?: number;
      lang?: string;
      preferFemale?: boolean;
      onViseme?: (v: Viseme) => void;
      onEnd?: () => void;
    } = {}
  ): void {
    this.stopSpeaking();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      opts.onEnd?.();
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = opts.lang || 'en-IN';
    utter.pitch = opts.pitch ?? 1;
    utter.rate = opts.rate ?? 0.96;

    const voices = window.speechSynthesis.getVoices();
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const chosen =
      enVoices.find((v) =>
        opts.preferFemale ? /female|veena|heera|samantha|aria|zira/i.test(v.name) : /male|rishi|daniel|david|guy/i.test(v.name)
      ) ||
      enVoices.find((v) => v.lang.includes('IN')) ||
      enVoices[0];
    if (chosen) utter.voice = chosen;

    let idx = 0;
    const visemes: Viseme[] = ['aa', 'ee', 'oo', 'mbp', 'fv', 'closed'];
    this.visemeTimer = window.setInterval(() => {
      idx += 1;
      opts.onViseme?.(visemes[idx % visemes.length]);
    }, 105);

    utter.onboundary = (ev) => {
      const ch = text[ev.charIndex] || 'a';
      opts.onViseme?.(pickVisemeFromChar(ch));
    };

    const finish = () => {
      window.clearInterval(this.visemeTimer);
      opts.onViseme?.('closed');
      opts.onEnd?.();
    };

    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
  }

  stopSpeaking(): void {
    if (this.visemeTimer) {
      window.clearInterval(this.visemeTimer);
      this.visemeTimer = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  startListening(callbacks: {
    lang?: string;
    onTranscript: (finalText: string, interimText: string) => void;
    onError?: (err: string) => void;
    onEnd?: () => void;
  }): boolean {
    const Ctor = getSpeechCtor();
    if (!Ctor) return false;
    this.stopListening();

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = callbacks.lang || 'en-IN';
    let finalAcc = '';
    this.shouldKeepListening = true;
    this.listening = true;

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalAcc += (finalAcc ? ' ' : '') + res[0].transcript.trim();
        } else {
          interim += res[0].transcript;
        }
      }
      callbacks.onTranscript(finalAcc, interim.trim());
    };

    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' && this.shouldKeepListening) return;
      callbacks.onError?.(ev.error);
    };

    rec.onend = () => {
      if (this.shouldKeepListening) {
        try {
          rec.start();
          return;
        } catch {
          // stop cleanly below
        }
      }
      this.listening = false;
      callbacks.onEnd?.();
    };

    try {
      rec.start();
      this.recognition = rec;
      return true;
    } catch {
      this.listening = false;
      return false;
    }
  }

  stopListening(): void {
    this.shouldKeepListening = false;
    this.listening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }

  isListening(): boolean {
    return this.listening;
  }
}

export const SpeechService = new SpeechServiceImpl();
