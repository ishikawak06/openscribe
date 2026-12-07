export type TranscriptionMode = 'cheetah' | 'dolphin' | 'whale';

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptItem {
  id: string;
  title: string;
  folderId: string | null;
  language: string;
  mode: TranscriptionMode;
  translateToEnglish: boolean;
  durationSec: number;
  createdAt: string;
  segments: TranscriptSegment[];
  hasMedia?: boolean;
  mediaType?: string;
}

export interface Folder {
  id: string;
  name: string;
}

export type ExportFormat = 'txt' | 'srt' | 'vtt' | 'csv';

export const MODE_INFO: Record<
  TranscriptionMode,
  { label: string; badge: string; model: string; sizeHint: string; desc: string }
> = {
  cheetah: {
    label: 'Cheetah',
    badge: 'Fastest',
    model: 'Xenova/whisper-tiny',
    sizeHint: '~40 MB cache',
    desc: 'Paling cepat untuk draft & catatan singkat',
  },
  dolphin: {
    label: 'Dolphin',
    badge: 'Balanced',
    model: 'Xenova/whisper-base',
    sizeHint: '~75 MB cache',
    desc: 'Seimbang antara kecepatan dan akurasi',
  },
  whale: {
    label: 'Whale',
    badge: 'Most Accurate',
    model: 'Xenova/whisper-small',
    sizeHint: '~240 MB cache',
    desc: 'Akurasi tertinggi untuk multi-bahasa & audio kompleks',
  },
};

export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'auto', label: 'Auto-detect Language' },
  { code: 'indonesian', label: 'Indonesian (Bahasa Indonesia)' },
  { code: 'english', label: 'English' },
  { code: 'malay', label: 'Malay (Bahasa Melayu)' },
  { code: 'arabic', label: 'Arabic' },
  { code: 'japanese', label: 'Japanese' },
  { code: 'korean', label: 'Korean' },
  { code: 'chinese', label: 'Chinese (Mandarin)' },
  { code: 'spanish', label: 'Spanish' },
  { code: 'french', label: 'French' },
  { code: 'german', label: 'German' },
  { code: 'portuguese', label: 'Portuguese' },
  { code: 'russian', label: 'Russian' },
  { code: 'hindi', label: 'Hindi' },
  { code: 'thai', label: 'Thai' },
  { code: 'vietnamese', label: 'Vietnamese' },
  { code: 'dutch', label: 'Dutch' },
  { code: 'italian', label: 'Italian' },
  { code: 'turkish', label: 'Turkish' },
];
