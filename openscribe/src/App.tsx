import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileAudio,
  Folder as FolderIcon,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { TranscribeModal, type TranscribeSubmitOptions } from './components/TranscribeModal';
import { TranscriptViewer } from './components/TranscriptViewer';
import {
  MODE_INFO,
  type ExportFormat,
  type Folder,
  type TranscriptItem,
  type TranscriptSegment,
} from './types';
import { decodeAudioTo16kMono } from './utils/audio';
import { downloadTranscript, exportBulkZip, formatTime } from './utils/formats';
import {
  deleteMediaBlob,
  loadFolders,
  loadTranscripts,
  saveFolders,
  saveMediaBlob,
  saveTranscripts,
} from './utils/storage';

interface ActiveJob {
  id: string;
  title: string;
  stage: 'decoding' | 'loading' | 'transcribing';
  progress: number;
  message: string;
}

export function App() {
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>(loadTranscripts);
  const [folders, setFolders] = useState<Folder[]>(loadFolders);
  const [activeFolder, setActiveFolder] = useState<string | 'all' | 'uncategorized'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // New folder inline UI
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Bulk export format
  const [bulkFormat, setBulkFormat] = useState<ExportFormat>('txt');

  // Transcription queue & worker
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const queueBusyRef = useRef(false);
  const pendingQueueRef = useRef<
    {
      item: TranscribeSubmitOptions['items'][number];
      options: Omit<TranscribeSubmitOptions, 'items'>;
    }[]
  >([]);

  useEffect(() => {
    saveTranscripts(transcripts);
  }, [transcripts]);

  useEffect(() => {
    saveFolders(folders);
  }, [folders]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  function getWorker(): Worker {
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('./workers/whisper.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return workerRef.current;
  }

  function runWhisperWorker(
    jobId: string,
    title: string,
    audio: Float32Array,
    durationSec: number,
    options: Omit<TranscribeSubmitOptions, 'items'>,
  ): Promise<TranscriptSegment[]> {
    return new Promise((resolve, reject) => {
      const worker = getWorker();
      const onMessage = (e: MessageEvent) => {
        const msg = e.data;
        if (msg.id !== jobId) return;

        if (msg.type === 'status') {
          setActiveJob({
            id: jobId,
            title,
            stage: msg.stage,
            progress: msg.progress ?? 0,
            message: msg.message,
          });
        } else if (msg.type === 'done') {
          worker.removeEventListener('message', onMessage);
          resolve(msg.segments as TranscriptSegment[]);
        } else if (msg.type === 'error') {
          worker.removeEventListener('message', onMessage);
          reject(new Error(msg.error));
        }
      };

      worker.addEventListener('message', onMessage);
      worker.postMessage(
        {
          id: jobId,
          audio,
          durationSec,
          mode: options.mode,
          language: options.language,
          translateToEnglish: options.translateToEnglish,
        },
        [audio.buffer],
      );
    });
  }

  async function processQueue() {
    if (queueBusyRef.current) return;
    queueBusyRef.current = true;
    setJobError(null);

    try {
      while (pendingQueueRef.current.length > 0) {
        const task = pendingQueueRef.current.shift()!;
        const id = crypto.randomUUID();
        const title = task.item.title;

        try {
          setActiveJob({
            id,
            title,
            stage: 'decoding',
            progress: 10,
            message: 'Membaca & mengonversi audio di browser...',
          });

          const { audio, durationSec } = await decodeAudioTo16kMono(task.item.file);
          await saveMediaBlob(id, task.item.file);

          const segments = await runWhisperWorker(id, title, audio, durationSec, task.options);

          const nextItem: TranscriptItem = {
            id,
            title,
            folderId: task.options.folderId,
            language: task.options.language,
            mode: task.options.mode,
            translateToEnglish: task.options.translateToEnglish,
            durationSec,
            createdAt: new Date().toISOString(),
            segments,
            hasMedia: true,
            mediaType: task.item.mediaType,
          };

          setTranscripts((prev) => [nextItem, ...prev]);
        } catch (err) {
          setJobError(
            `${title}: ${err instanceof Error ? err.message : 'Gagal mentranskripsi file.'}`,
          );
        }
      }
    } finally {
      setActiveJob(null);
      queueBusyRef.current = false;
    }
  }

  function handleTranscribeSubmit(options: TranscribeSubmitOptions) {
    for (const item of options.items) {
      pendingQueueRef.current.push({
        item,
        options: {
          language: options.language,
          mode: options.mode,
          translateToEnglish: options.translateToEnglish,
          folderId: options.folderId,
        },
      });
    }
    void processQueue();
  }

  const filteredTranscripts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transcripts.filter((t) => {
      if (activeFolder === 'uncategorized' && t.folderId !== null) return false;
      if (activeFolder !== 'all' && activeFolder !== 'uncategorized' && t.folderId !== activeFolder)
        return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.segments.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [transcripts, activeFolder, search]);

  const activeTranscript = useMemo(
    () => transcripts.find((t) => t.id === selectedId) ?? null,
    [transcripts, selectedId],
  );

  function createFolder(e: React.FormEvent) {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    const folder: Folder = { id: crypto.randomUUID(), name };
    setFolders((prev) => [...prev, folder]);
    setNewFolderName('');
    setAddingFolder(false);
    setActiveFolder(folder.id);
  }

  function deleteFolder(id: string) {
    setFolders((prev) => prev.filter((f) => f.id !== id));
    setTranscripts((prev) => prev.map((t) => (t.folderId === id ? { ...t, folderId: null } : t)));
    if (activeFolder === id) setActiveFolder('all');
  }

  function toggleChecked(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    const visibleIds = filteredTranscripts.map((t) => t.id);
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checkedIds.has(id));
    setCheckedIds(allChecked ? new Set() : new Set(visibleIds));
  }

  function deleteTranscripts(ids: string[]) {
    const idSet = new Set(ids);
    ids.forEach((id) => void deleteMediaBlob(id));
    setTranscripts((prev) => prev.filter((t) => !idSet.has(t.id)));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    if (selectedId && idSet.has(selectedId)) setSelectedId(null);
  }

  function moveCheckedToFolder(folderId: string | null) {
    setTranscripts((prev) =>
      prev.map((t) => (checkedIds.has(t.id) ? { ...t, folderId } : t)),
    );
    setCheckedIds(new Set());
  }

  async function handleBulkZip() {
    const items = transcripts.filter((t) => checkedIds.has(t.id));
    if (items.length === 0) return;
    await exportBulkZip(items, bulkFormat);
  }

  return (
    <div className="bg-grid-canvas min-h-screen">
      {/* Top Navbar — No Login, 100% Free */}
      <header className="no-print sticky top-0 z-30 bg-[#0066ff] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="flex items-center gap-2.5 text-left"
          >
            <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0" fill="none">
              <rect width="64" height="64" rx="16" fill="#ffffff" fillOpacity="0.16" />
              <path
                d="M21 24c-5 0-9 3.6-9 8s4 8 9 8c4.4 0 7.5-3.4 11-8 3.5 4.6 6.6 8 11 8 5 0 9-3.6 9-8s-4-8-9-8c-4.4 0-7.5 3.4-11 8-3.5-4.6-6.6-8-11-8Z"
                stroke="#ffffff"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <span className="text-lg font-extrabold tracking-tight">OpenScribe</span>
              <span className="ml-2 hidden rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100 sm:inline-block">
                100% Free · No Login
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0066ff] shadow-xs transition hover:bg-blue-50"
          >
            <Plus className="h-4 w-4" />
            Transcribe Files
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Active Progress Banner */}
        {activeJob && (
          <div className="no-print mb-5 rounded-2xl border border-blue-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Loader2 className="h-5 w-5 animate-spin text-[#0066ff]" />
                <div>
                  <p className="text-sm font-bold text-slate-900">{activeJob.title}</p>
                  <p className="text-xs text-slate-600">{activeJob.message}</p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#0066ff]">{activeJob.progress}%</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#0066ff] transition-all duration-300"
                style={{ width: `${Math.max(8, activeJob.progress)}%` }}
              />
            </div>
          </div>
        )}

        {jobError && (
          <div className="no-print mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            <span>{jobError}</span>
            <button
              type="button"
              onClick={() => setJobError(null)}
              className="ml-4 font-bold underline"
            >
              Tutup
            </button>
          </div>
        )}

        {activeTranscript ? (
          <TranscriptViewer
            key={activeTranscript.id}
            item={activeTranscript}
            onBack={() => setSelectedId(null)}
            onUpdate={(updated) =>
              setTranscripts((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            {/* Left Sidebar */}
            <aside className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Folders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setAddingFolder((v) => !v)}
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0066ff]"
                    title="Buat Folder Baru"
                  >
                    <FolderPlus className="h-4 w-4" />
                  </button>
                </div>

                {addingFolder && (
                  <form onSubmit={createFolder} className="mb-3 flex gap-1.5">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Nama folder..."
                      autoFocus
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-[#0066ff] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0066ff] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      OK
                    </button>
                  </form>
                )}

                <nav className="space-y-1 text-sm">
                  <button
                    type="button"
                    onClick={() => setActiveFolder('all')}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 font-medium transition ${
                      activeFolder === 'all'
                        ? 'bg-blue-50 font-semibold text-[#0066ff]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4" />
                      All Transcripts
                    </span>
                    <span className="text-xs text-slate-400">{transcripts.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveFolder('uncategorized')}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 font-medium transition ${
                      activeFolder === 'uncategorized'
                        ? 'bg-blue-50 font-semibold text-[#0066ff]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <FolderIcon className="h-4 w-4" />
                      Uncategorized
                    </span>
                    <span className="text-xs text-slate-400">
                      {transcripts.filter((t) => t.folderId === null).length}
                    </span>
                  </button>

                  {folders.map((folder) => (
                    <div key={folder.id} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveFolder(folder.id)}
                        className={`flex flex-1 items-center justify-between rounded-xl px-3 py-2 text-left font-medium transition ${
                          activeFolder === folder.id
                            ? 'bg-blue-50 font-semibold text-[#0066ff]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <FolderIcon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="text-xs text-slate-400">
                          {transcripts.filter((t) => t.folderId === folder.id).length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFolder(folder.id)}
                        className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 group-hover:block"
                        title="Hapus folder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </nav>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-xs text-slate-300 shadow-xs">
                <div className="mb-1.5 flex items-center gap-1.5 font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Gratis &amp; Privat di Browser
                </div>
                <p className="leading-relaxed text-slate-300">
                  Tanpa akun dan tanpa limit harian. Audio diproses langsung di perangkat Anda
                  menggunakan AI Whisper (WebAssembly) dan tersimpan lokal di browser.
                </p>
              </div>
            </aside>

            {/* Main Dashboard Area */}
            <section className="space-y-4">
              {/* Search & Bulk Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari judul atau isi transkrip..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#0066ff] focus:bg-white focus:outline-none"
                  />
                </div>

                {checkedIds.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#0066ff]">
                      {checkedIds.size} dipilih
                    </span>

                    {folders.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          moveCheckedToFolder(val === '__none__' ? null : val);
                          e.target.value = '';
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <option value="">Pindah ke Folder...</option>
                        <option value="__none__">Uncategorized</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex items-center overflow-hidden rounded-lg border border-slate-200">
                      <select
                        value={bulkFormat}
                        onChange={(e) => setBulkFormat(e.target.value as ExportFormat)}
                        className="bg-slate-50 px-2 py-1.5 text-xs font-bold uppercase text-slate-700 focus:outline-none"
                      >
                        <option value="txt">TXT</option>
                        <option value="srt">SRT</option>
                        <option value="vtt">VTT</option>
                        <option value="csv">CSV</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleBulkZip}
                        className="inline-flex items-center gap-1 bg-[#0066ff] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export ZIP
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteTranscripts(Array.from(checkedIds))}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              {/* Transcripts Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                {filteredTranscripts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                    <FileAudio className="mb-3 h-10 w-10 text-slate-300" />
                    <h3 className="text-base font-bold text-slate-800">Belum ada transkrip</h3>
                    <p className="mt-1 max-w-sm text-xs text-slate-500">
                      Unggah file audio/video atau rekam suara langsung dari mikrofon Anda secara
                      gratis tanpa login.
                    </p>
                    <button
                      type="button"
                      onClick={() => setModalOpen(true)}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0066ff] px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" />
                      Transcribe Files
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="w-10 px-4 py-3">
                            <button
                              type="button"
                              onClick={toggleAllVisible}
                              className="text-slate-400 hover:text-[#0066ff]"
                              title="Pilih semua"
                            >
                              <CheckSquare className="h-4 w-4" />
                            </button>
                          </th>
                          <th className="px-4 py-3">Nama File</th>
                          <th className="hidden px-4 py-3 sm:table-cell">Mode</th>
                          <th className="hidden px-4 py-3 md:table-cell">Durasi</th>
                          <th className="hidden px-4 py-3 lg:table-cell">Tanggal</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTranscripts.map((item) => {
                          const checked = checkedIds.has(item.id);
                          return (
                            <tr
                              key={item.id}
                              className={`transition hover:bg-blue-50/40 ${
                                checked ? 'bg-blue-50/60' : ''
                              }`}
                            >
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleChecked(item.id)}
                                  className="h-4 w-4 rounded border-slate-300 text-[#0066ff]"
                                />
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(item.id)}
                                  className="group text-left"
                                >
                                  <div className="font-semibold text-slate-900 group-hover:text-[#0066ff]">
                                    {item.title}
                                  </div>
                                  <div className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                                    {item.segments[0]?.text ?? 'Klik untuk membuka transkrip'}
                                  </div>
                                </button>
                              </td>
                              <td className="hidden px-4 py-3 sm:table-cell">
                                <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#0066ff]">
                                  {MODE_INFO[item.mode].label}
                                </span>
                              </td>
                              <td className="hidden px-4 py-3 font-mono text-xs text-slate-600 md:table-cell">
                                {formatTime(item.durationSec)}
                              </td>
                              <td className="hidden px-4 py-3 text-xs text-slate-500 lg:table-cell">
                                {new Date(item.createdAt).toLocaleDateString('id-ID')}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => downloadTranscript(item, 'txt', true)}
                                    className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-[#0066ff]"
                                    title="Download TXT"
                                  >
                                    TXT
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadTranscript(item, 'srt')}
                                    className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-[#0066ff]"
                                    title="Download SRT"
                                  >
                                    SRT
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteTranscripts([item.id])}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    title="Hapus"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {modalOpen && (
        <TranscribeModal
          open={modalOpen}
          folders={folders}
          defaultFolderId={
            activeFolder !== 'all' && activeFolder !== 'uncategorized' ? activeFolder : null
          }
          onClose={() => setModalOpen(false)}
          onSubmit={handleTranscribeSubmit}
        />
      )}
    </div>
  );
}

export default App;
