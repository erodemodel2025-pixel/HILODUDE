import { FILLER_WORDS, LEVEL_XP_STEP } from '@/src/constants/config';
import type { StudentLevel } from '@/src/types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return 'today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return 'never yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffDays = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (diffDays <= 0) return 'earlier today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatShortDate(iso);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function calcWpm(text: string, durationSec: number): number {
  const words = countWords(text);
  if (words === 0) return 0;
  const mins = Math.max(durationSec, 3) / 60;
  return Math.min(260, Math.round(words / mins));
}

export function detectFillers(text: string): Record<string, number> {
  const lower = ` ${text.toLowerCase().replace(/[^a-z\s']/g, ' ')} `;
  const counts: Record<string, number> = {};
  for (const filler of FILLER_WORDS) {
    const escaped = filler.replace(/\s+/g, '\\s+');
    const regex = new RegExp(`\\b${escaped}\\b`, 'g');
    const matches = lower.match(regex);
    if (matches && matches.length > 0) {
      counts[filler] = matches.length;
    }
  }
  return counts;
}

export function vocabVarietyScore(text: string): number {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (words.length === 0) return 0;
  const unique = new Set(words).size;
  return Math.min(100, Math.round((unique / words.length) * 100));
}

export function clampScore(val: unknown, min = 0, max = 10): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

export function calcLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / LEVEL_XP_STEP) + 1);
}

export function xpIntoLevel(xp: number): { current: number; needed: number; pct: number } {
  const current = xp % LEVEL_XP_STEP;
  const needed = LEVEL_XP_STEP;
  return { current, needed, pct: Math.round((current / needed) * 100) };
}

export function mistakeHeading(level: StudentLevel): string {
  return level === 'junior' ? "Let's polish this!" : 'Mistakes Found';
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>): void {
  const escapeCell = (val: string | number | boolean) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function highlightDiff(original: string, corrected: string): { origParts: Array<{ text: string; changed: boolean }>; corrParts: Array<{ text: string; changed: boolean }> } {
  const origWords = original.split(/\s+/).filter(Boolean);
  const corrWords = corrected.split(/\s+/).filter(Boolean);
  const origSet = new Set(origWords.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const corrSet = new Set(corrWords.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')));
  return {
    origParts: origWords.map((w) => ({
      text: w,
      changed: !corrSet.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')),
    })),
    corrParts: corrWords.map((w) => ({
      text: w,
      changed: !origSet.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')),
    })),
  };
}
