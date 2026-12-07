# OpenScribe — Transkripsi Audio & Video Gratis di Browser

Aplikasi web transkripsi bergaya TurboScribe yang **100% gratis, tanpa login/akun, dan tanpa server backend**. Seluruh proses AI (OpenAI Whisper via `@huggingface/transformers`) berjalan langsung di browser pengguna dan hasilnya tersimpan lokal di `localStorage` / `IndexedDB`.

## Fitur Utama
- **Tanpa Login & Tanpa Batas Harian:** Langsung masuk ke dashboard.
- **Upload Drag & Drop + Rekam Mikrofon:** Mendukung MP3, MP4, M4A, MOV, WAV, OGG, WEBM, AAC, FLAC, atau rekam langsung dari browser.
- **3 Mode Whisper:** `Cheetah` (Whisper Tiny), `Dolphin` (Whisper Base), `Whale` (Whisper Small), plus pilihan bahasa & *Translate to English*.
- **Manajemen Folder & Bulk Actions:** Buat folder, cari transkrip, pindah folder, hapus massal, dan **Bulk Export ZIP**.
- **Editor & Export Lengkap:** Pemutar audio/video sinkron timestamp, edit teks langsung, export ke **TXT, SRT, VTT, CSV, dan PDF (Print)**.

## Cara Deploy ke GitHub Pages
1. Ekstrak file RAR ini ke satu folder proyek.
2. Buat repository baru di GitHub, lalu push seluruh isi folder (termasuk `.github/workflows/deploy.yml`) ke branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial OpenScribe"
   git branch -M main
   git remote add origin https://github.com/<username>/<nama-repo>.git
   git push -u origin main
   ```
3. Buka **Settings → Pages** di repository GitHub Anda, lalu pada **Build and deployment → Source** pilih **GitHub Actions**.
4. Workflow akan otomatis melakukan build dan menerbitkan situs Anda ke `https://<username>.github.io/<nama-repo>/`.

## Menjalankan di Lokal
```bash
npm install
npm run dev
```
