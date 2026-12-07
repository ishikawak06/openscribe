import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, safeFileName, toCsv, toSrt, toTxt, toVtt } from '../src/utils/formats.ts';
import type { TranscriptItem } from '../src/types.ts';

const sample: TranscriptItem = {
  id: '1',
  title: 'Meeting "Q1".mp3',
  folderId: null,
  language: 'indonesian',
  mode: 'dolphin',
  translateToEnglish: false,
  durationSec: 65,
  createdAt: '2026-12-07T00:00:00Z',
  segments: [
    { start: 0, end: 5.5, text: 'Halo, dunia!' },
    { start: 61, end: 65, text: 'Kata "penting" di sini' },
  ],
};

test('formatTime formats MM:SS and HH:MM:SS', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(65), '01:05');
  assert.equal(formatTime(3661), '01:01:01');
  assert.equal(formatTime(-5), '00:00');
});

test('export formats generate valid TXT, SRT, VTT, and CSV', () => {
  assert.equal(toTxt(sample, false), 'Halo, dunia! Kata "penting" di sini');
  assert.match(toTxt(sample, true), /\[00:00\] Halo, dunia!/);
  assert.match(toSrt(sample), /1\n00:00:00,000 --> 00:00:05,500\nHalo, dunia!/);
  assert.match(toVtt(sample), /^WEBVTT\n\n00:00:00\.000 --> 00:00:05\.500/);
  assert.match(toCsv(sample), /01:01,01:05,"Kata ""penting"" di sini"/);
  assert.equal(safeFileName('Meeting "Q1".mp3'), 'Meeting _Q1_');
});
