import JSZip from 'jszip';
import type { ExportFormat, TranscriptItem } from '../types';

function clampSec(sec: number): number {
  return Number.isFinite(sec) && sec > 0 ? sec : 0;
}

export function formatTime(sec: number): string {
  const total = Math.floor(clampSec(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatSubtitleTime(sec: number, msSep: ',' | '.'): string {
  const safe = clampSec(sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${msSep}${pad(ms, 3)}`;
}

export function toTxt(item: TranscriptItem, includeTimestamps = false): string {
  return item.segments
    .map((seg) =>
      includeTimestamps ? `[${formatTime(seg.start)}] ${seg.text.trim()}` : seg.text.trim(),
    )
    .filter(Boolean)
    .join(includeTimestamps ? '\n\n' : ' ');
}

export function toSrt(item: TranscriptItem): string {
  return item.segments
    .map((seg, i) => {
      const start = formatSubtitleTime(seg.start, ',');
      const end = formatSubtitleTime(Math.max(seg.end, seg.start + 0.5), ',');
      return `${i + 1}\n${start} --> ${end}\n${seg.text.trim()}`;
    })
    .join('\n\n');
}

export function toVtt(item: TranscriptItem): string {
  const body = item.segments
    .map((seg) => {
      const start = formatSubtitleTime(seg.start, '.');
      const end = formatSubtitleTime(Math.max(seg.end, seg.start + 0.5), '.');
      return `${start} --> ${end}\n${seg.text.trim()}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function toCsv(item: TranscriptItem): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = item.segments.map((seg) =>
    [formatTime(seg.start), formatTime(seg.end), esc(seg.text.trim())].join(','),
  );
  return ['Start,End,Text', ...rows].join('\n');
}

export function formatTranscript(
  item: TranscriptItem,
  format: ExportFormat,
  includeTimestamps = false,
): string {
  switch (format) {
    case 'txt':
      return toTxt(item, includeTimestamps);
    case 'srt':
      return toSrt(item);
    case 'vtt':
      return toVtt(item);
    case 'csv':
      return toCsv(item);
  }
}

export function safeFileName(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_\-\s]/g, '_').trim() || 'transcript';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTranscript(
  item: TranscriptItem,
  format: ExportFormat,
  includeTimestamps = false,
): void {
  const content = formatTranscript(item, format, includeTimestamps);
  const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';
  downloadBlob(new Blob([content], { type: mime }), `${safeFileName(item.title)}.${format}`);
}

export async function exportBulkZip(
  items: TranscriptItem[],
  format: ExportFormat,
): Promise<void> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of items) {
    const base = safeFileName(item.title);
    const count = usedNames.get(base) ?? 0;
    usedNames.set(base, count + 1);
    const name = count === 0 ? `${base}.${format}` : `${base}_${count + 1}.${format}`;
    zip.file(name, formatTranscript(item, format, true));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(blob, `openscribe-export-${format}.zip`);
}
