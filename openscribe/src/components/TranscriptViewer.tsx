import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  Printer,
} from 'lucide-react';
import { MODE_INFO, type ExportFormat, type TranscriptItem } from '../types';
import { downloadTranscript, formatTime, toTxt } from '../utils/formats';
import { getMediaBlob } from '../utils/storage';

interface TranscriptViewerProps {
  item: TranscriptItem;
  onBack: () => void;
  onUpdate: (updated: TranscriptItem) => void;
}

export function TranscriptViewer({ item, onBack, onUpdate }: TranscriptViewerProps) {
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [copied, setCopied] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | null = null;

    if (item.hasMedia) {
      getMediaBlob(item.id).then((blob) => {
        if (!active || !blob) return;
        url = URL.createObjectURL(blob);
        setMediaUrl(url);
      });
    }

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id, item.hasMedia]);

  function handleCopy() {
    const text = toTxt(item, showTimestamps);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  function handleSegmentEdit(idx: number, nextText: string) {
    const segments = item.segments.map((seg, i) => (i === idx ? { ...seg, text: nextText } : seg));
    onUpdate({ ...item, segments });
  }

  function seekTo(sec: number) {
    if (!mediaRef.current) return;
    mediaRef.current.currentTime = sec;
    mediaRef.current.play().catch(() => {});
  }

  const isVideo = item.mediaType?.startsWith('video/');

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTimestamps((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              showTimestamps
                ? 'border-[#0066ff] bg-blue-50 text-[#0066ff]'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Timestamps
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>

          {(['txt', 'srt', 'vtt', 'csv'] as ExportFormat[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => downloadTranscript(item, fmt, showTimestamps)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold uppercase text-slate-700 hover:bg-blue-50 hover:text-[#0066ff]"
            >
              <Download className="h-3 w-3" />
              {fmt}
            </button>
          ))}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0066ff] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF / Print
          </button>
        </div>
      </div>

      {/* Media Player */}
      {mediaUrl && (
        <div className="no-print overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 p-3 shadow-xs">
          {isVideo ? (
            <video
              ref={(el) => {
                mediaRef.current = el;
              }}
              src={mediaUrl}
              controls
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              className="mx-auto max-h-72 w-full rounded-lg"
            />
          ) : (
            <audio
              ref={(el) => {
                mediaRef.current = el;
              }}
              src={mediaUrl}
              controls
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              className="w-full"
            />
          )}
        </div>
      )}

      {/* Transcript Content Card */}
      <div className="print-only-area rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 border-b border-slate-100 pb-4">
          <input
            type="text"
            value={item.title}
            onChange={(e) => onUpdate({ ...item, title: e.target.value })}
            className="w-full text-xl font-bold text-slate-900 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-[#0066ff]">
              {MODE_INFO[item.mode].label}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium capitalize">
              {item.language === 'auto' ? 'Auto-detect' : item.language}
            </span>
            {item.translateToEnglish && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                Translated → EN
              </span>
            )}
            <span>Durasi: {formatTime(item.durationSec)}</span>
            <span>·</span>
            <span>{new Date(item.createdAt).toLocaleString('id-ID')}</span>
          </div>
        </div>

        <div className="space-y-3">
          {item.segments.length === 0 ? (
            <p className="text-sm text-slate-500">Tidak ada teks terdeteksi pada audio ini.</p>
          ) : (
            item.segments.map((seg, idx) => {
              const isPlayingHere =
                mediaUrl !== null && currentTime >= seg.start && currentTime <= seg.end;
              return (
                <div
                  key={idx}
                  className={`group flex items-start gap-3 rounded-xl p-2 transition ${
                    isPlayingHere ? 'bg-blue-50/80 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                  }`}
                >
                  {showTimestamps && (
                    <button
                      type="button"
                      onClick={() => seekTo(seg.start)}
                      title={mediaUrl ? 'Lompat ke menit ini' : undefined}
                      className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                        mediaUrl
                          ? 'cursor-pointer bg-slate-100 text-[#0066ff] hover:bg-blue-100'
                          : 'cursor-default bg-slate-100 text-slate-500'
                      }`}
                    >
                      {formatTime(seg.start)}
                    </button>
                  )}
                  <textarea
                    value={seg.text}
                    rows={Math.max(1, Math.ceil(seg.text.length / 85))}
                    onChange={(e) => handleSegmentEdit(idx, e.target.value)}
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-300 rounded px-1"
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
