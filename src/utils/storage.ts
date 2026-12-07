import type { Folder, TranscriptItem } from '../types';

const TRANSCRIPTS_KEY = 'openscribe_transcripts_v1';
const FOLDERS_KEY = 'openscribe_folders_v1';
const DB_NAME = 'openscribe_media_db';
const STORE_NAME = 'media_blobs';

const SAMPLE_TRANSCRIPT: TranscriptItem = {
  id: 'sample-welcome',
  title: 'Contoh Transkrip — Pengenalan OpenScribe.mp3',
  folderId: null,
  language: 'indonesian',
  mode: 'dolphin',
  translateToEnglish: false,
  durationSec: 28,
  createdAt: new Date().toISOString(),
  segments: [
    {
      start: 0,
      end: 8,
      text: 'Selamat datang di OpenScribe! Aplikasi transkripsi audio dan video ini sepenuhnya gratis tanpa login dan tanpa batas harian.',
    },
    {
      start: 8,
      end: 18,
      text: 'Semua proses AI Whisper berjalan langsung di browser Anda sehingga file audio Anda tetap privat dan tidak dikirim ke server mana pun.',
    },
    {
      start: 18,
      end: 28,
      text: 'Klik tombol Transcribe Files di atas untuk mengunggah file audio atau merekam suara langsung, lalu export ke TXT, SRT, VTT, CSV, atau PDF.',
    },
  ],
};

export function loadTranscripts(): TranscriptItem[] {
  try {
    const raw = localStorage.getItem(TRANSCRIPTS_KEY);
    if (!raw) return [SAMPLE_TRANSCRIPT];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [SAMPLE_TRANSCRIPT];
  } catch {
    return [SAMPLE_TRANSCRIPT];
  }
}

export function saveTranscripts(items: TranscriptItem[]): void {
  try {
    localStorage.setItem(TRANSCRIPTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors on localStorage
  }
}

export function loadFolders(): Folder[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFolders(folders: Folder[]): void {
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore quota errors
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB quota/availability issues; transcript text is still saved.
  }
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
