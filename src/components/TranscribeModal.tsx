import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileAudio,
  Mic,
  Sparkles,
  Square,
  Upload,
  X,
  Zap,
  Check,
  Star,
} from 'lucide-react';
import { LANGUAGES, MODE_INFO, type Folder, type TranscriptionMode } from '../types';
import { formatTime } from '../utils/formats';

export interface TranscribeSubmitItem {
  file: Blob;
  title: string;
  mediaType: string;
}

export interface TranscribeSubmitOptions {
  items: TranscribeSubmitItem[];
  language: string;
  mode: TranscriptionMode;
  translateToEnglish: boolean;
  folderId: string | null;
}

interface TranscribeModalProps {
  open: boolean;
  folders: Folder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onSubmit: (options: TranscribeSubmitOptions) => void;
}

const ACCEPTED_TYPES =
  'audio/*,video/*,.mp3,.mp4,.m4a,.mov,.aac,.wav,.ogg,.opus,.mpeg,.wma,.wmv,.webm,.mkv,.flac';

export function TranscribeModal({
  open,
  folders,
  defaultFolderId,
  onClose,
  onSubmit,
}: TranscribeModalProps) {
  const [files, setFiles] = useState<TranscribeSubmitItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [language, setLanguage] = useState('indonesian');
  const [mode, setMode] = useState<TranscriptionMode>('dolphin');
  const [translateToEnglish, setTranslateToEnglish] = useState(false);
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Microphone recording state
  const [recordMode, setRecordMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      stopRecordingCleanup();
    };
  }, []);

  function stopRecordingCleanup() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    setRecording(false);
  }

  if (!open) return null;

  function addFileList(list: FileList | null) {
    if (!list) return;
    const next: TranscribeSubmitItem[] = Array.from(list).map((f) => ({
      file: f,
      title: f.name,
      mediaType: f.type || 'audio/mpeg',
    }));
    setFiles((prev) => [...prev, ...next]);
  }

  async function startRecording() {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const stamp = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).replace(/[:.]/g, '-');
        setFiles((prev) => [
          ...prev,
          { file: blob, title: `Rekaman-${stamp}.webm`, mediaType: mime },
        ]);
        stream.getTracks().forEach((t) => t.stop());
        setRecordMode(false);
        setRecordSec(0);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSec(0);
      timerRef.current = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    } catch {
      setRecordError('Izin mikrofon ditolak atau perangkat audio tidak ditemukan.');
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (files.length === 0) return;
    onSubmit({
      items: files,
      language,
      mode,
      translateToEnglish,
      folderId,
    });
    setFiles([]);
    onClose();
  }

  const modeIcons: Record<TranscriptionMode, React.ReactNode> = {
    cheetah: <Zap className="h-4 w-4" />,
    dolphin: <Check className="h-4 w-4" />,
    whale: <Star className="h-4 w-4" />,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#0066ff]" />
            <h2 className="text-lg font-bold text-slate-900">Transcribe Files</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Input Mode Toggle */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-700">Audio / Video File</span>
            <button
              type="button"
              onClick={() => {
                if (recording) stopRecording();
                setRecordMode((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                recordMode
                  ? 'border-[#0066ff] bg-blue-50 text-[#0066ff]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {recordMode ? 'Kembali ke Upload' : 'Record Mic'}
            </button>
          </div>

          {recordMode ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-6 text-center">
              <div className="mb-3 text-2xl font-mono font-bold text-slate-800">
                {formatTime(recordSec)}
              </div>
              {recordError && (
                <p className="mb-3 text-xs font-medium text-red-600">{recordError}</p>
              )}
              {!recording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0066ff] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                >
                  <Mic className="h-4 w-4" />
                  Mulai Rekam
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700"
                >
                  <Square className="h-4 w-4 fill-current" />
                  Selesai & Gunakan Audio
                </button>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                addFileList(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
                dragOver
                  ? 'border-[#0066ff] bg-blue-50/60'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
              }`}
            >
              <Upload className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">
                Drag &amp; Drop audio atau video di sini
              </p>
              <p className="mt-1 text-xs text-slate-500">
                MP3, MP4, M4A, MOV, WAV, OGG, WEBM, AAC, FLAC
              </p>
              <span className="mt-3 inline-block rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-slate-700 shadow-2xs">
                BROWSE FILES
              </span>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_TYPES}
                onChange={(e) => addFileList(e.target.files)}
                className="hidden"
              />
            </div>
          )}

          {/* Selected Files List */}
          {files.length > 0 && (
            <ul className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
              {files.map((item, idx) => (
                <li
                  key={`${item.title}-${idx}`}
                  className="flex items-center justify-between rounded-md bg-white px-3 py-1.5 text-xs shadow-2xs"
                >
                  <span className="flex items-center gap-2 truncate font-medium text-slate-700">
                    <FileAudio className="h-4 w-4 shrink-0 text-[#0066ff]" />
                    <span className="truncate">{item.title}</span>
                    <span className="text-slate-400">
                      ({(item.file.size / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="ml-2 text-slate-400 hover:text-red-600"
                    aria-label="Hapus file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* Audio Language */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Audio Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0066ff] focus:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          {/* Transcription Mode */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Transcription Mode</span>
              <span className="text-xs text-slate-500">{MODE_INFO[mode].sizeHint}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(MODE_INFO) as TranscriptionMode[]).map((key) => {
                const info = MODE_INFO[key];
                const active = mode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMode(key)}
                    className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                      active
                        ? 'border-[#0066ff] bg-[#0066ff] text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-sm font-bold">
                      {modeIcons[key]}
                      <span>{info.label}</span>
                    </div>
                    <span
                      className={`mt-0.5 text-[11px] ${active ? 'text-blue-100' : 'text-slate-500'}`}
                    >
                      {info.badge}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{MODE_INFO[mode].desc}</p>
          </div>

          {/* More Settings Accordion */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700"
            >
              <span>More Settings (Translate &amp; Folder)</span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {showAdvanced && (
              <div className="space-y-3 border-t border-slate-200 px-4 py-3 text-sm">
                <label className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={translateToEnglish}
                    onChange={(e) => setTranslateToEnglish(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0066ff]"
                  />
                  <span>
                    <span className="block font-medium text-slate-800">
                      Transcribe to English
                    </span>
                    <span className="block text-xs text-slate-500">
                      Terjemahkan audio bahasa apa pun langsung menjadi teks Bahasa Inggris.
                    </span>
                  </span>
                </label>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Simpan ke Folder
                  </label>
                  <select
                    value={folderId ?? ''}
                    onChange={(e) => setFolderId(e.target.value || null)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="">Uncategorized (Tanpa Folder)</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={files.length === 0}
            className="w-full rounded-xl bg-[#0066ff] py-3 text-sm font-bold tracking-wide text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            TRANSCRIBE {files.length > 0 ? `(${files.length} FILE)` : ''}
          </button>

          <p className="text-center text-[11px] text-slate-500">
            100% Gratis · Tanpa Akun · Diproses langsung di browser Anda (Whisper AI).
          </p>
        </form>
      </div>
    </div>
  );
}
