<div align="center">

# 🏛️ SIDILAGA — Sistem Digital Layanan Gaji

### Dinas Pendidikan Provinsi Sumatera Utara

<p>
  <a href="https://sidilaga-disdik.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/PORTAL%20RESMI-SIDILAGA--DISDIK.VERCEL.APP-15803d?style=for-the-badge" alt="Portal Resmi SIDILAGA" />
  </a>
  <img src="https://img.shields.io/badge/INTEGRASI-SIMGAJI%20TASPEN%20%26%20E--ARSIP-1e3a8a?style=for-the-badge" alt="Integrasi SIMGAJI Taspen & E-Arsip" />
</p>
<p>
  <img src="https://img.shields.io/badge/CAKUPAN-14%20CABDIS%20%C2%B7%2033%20KAB%2FKOTA-d97706?style=for-the-badge" alt="Cakupan 14 Cabdis 33 Kab/Kota" />
  <img src="https://img.shields.io/badge/TAHUN%20ANGGARAN-2026%20%C2%B7%20V.3.0-0f172a?style=for-the-badge" alt="Tahun Anggaran 2026 V.3.0" />
</p>

<br />

**Solusi digital satu pintu Subbagian Keuangan untuk pencatatan layanan gaji ASN (PNS & PPPK), verifikasi SOP & SKPP, cetak tanda terima ber-QR Tracking, pengawasan kelebihan bayar (STS), serta pengarsipan siap audit se-Sumatera Utara.**

</div>

---

## ✨ Mengapa SIDILAGA Hadir?

Mengelola ribuan berkas layanan gaji guru dan pegawai dari **33 Kabupaten/Kota (14 Cabang Dinas)**, kantor Dinas Induk, hingga UPTD TIKP tidak lagi perlu pencatatan buku manual atau file Excel terpisah yang rawan duplikasi dan tercecer.

**SIDILAGA** menyederhanakan seluruh alur kerja operator gaji — mulai dari penerimaan berkas loket, pemeriksaan kelengkapan syarat sesuai SOP, penerbitan **Resi Digital ber-QR Code**, pemantauan **SLA hari kerja**, pengawasan **Kelebihan Bayar Gaji (STS/TGR)**, hingga rekapitulasi laporan PDF/Excel dan **E-Arsip Google Drive otomatis** — dalam satu aplikasi web modern yang cepat, bersih, dan responsif di laptop maupun HP.

---

## 🔄 Alur Kerja Cepat untuk Operator Gaji

```mermaid
flowchart LR
    A["1. Terima & Input Berkas<br/>(Pilih PNS/PPPK & Checklist SOP)"] --> B["2. Cetak Resi Digital (QR)<br/>(Serahkan ke Pemohon)"]
    B --> C["3. Verifikasi & Proses SIMGAJI<br/>(Pantau SLA & Status STS)"]
    C --> D["4. Selesai / Terbit SKPP<br/>(Tercatat di Audit Trail & Rekap)"]
```

1. **Input Berkas & Checklist SOP:** Pilih Satuan Kerja → Kab/Kota → Unit Kerja/Sekolah, isi identitas pemohon (**PNS/PPPK** & NIP 18 digit), lalu centang kelengkapan dokumen sesuai SOP layanan. Dokumen scan (PDF/foto) otomatis terkompresi dan tersimpan rapi di Google Drive (`Arsip_Penggajian_Dokumen / Tahun / Bulan / Kategori`).
2. **Cetak Resi Digital ber-QR Code:** Begitu data tersimpan, klik **Cetak Resi (QR)**. Pemohon cukup memindai QR Code dari HP untuk memantau progres berkasnya sendiri tanpa perlu menelepon atau datang berulang kali ke Medan.
3. **Verifikasi, Revisi (TMS), & Proses SIMGAJI:** Jika ada syarat yang belum tercentang, cukup klik **Buat Catatan TMS** — sistem otomatis menuliskan kekurangan berkas secara seragam dan menandai status **Revisi (TMS)**.
4. **Selesai, SKPP & Rekap Siap Audit:** Setelah proses SIMGAJI/SKPP tuntas, ubah status ke **Selesai** (bisa satuan atau **massal sekaligus**). Setiap perubahan otomatis terekam di **Audit Trail (`LOG_AKTIVITAS`)** dan langsung masuk ke **Rekap Bulanan (PDF Kop Resmi & Excel `.xlsx`)**.

---

## 🚀 Fitur Utama SIDILAGA

| Fitur | Manfaat Langsung bagi Operator & Pimpinan |
| :--- | :--- |
| **🧾 Resi Digital + QR Code Tracking** | Cetak tanda terima resmi berkop Disdikprovsu lengkap dengan QR Code yang langsung membuka halaman lacak berkas (`?track=ID`). |
| **✅ Checklist SOP Verifikasi (17 Layanan)** | Daftar persyaratan baku muncul otomatis sesuai jenis layanan, dilengkapi tombol **Buat Catatan TMS** otomatis dari syarat yang belum lengkap. |
| **🪪 Identitas PNS/PPPK & Pengawasan STS** | Membedakan berkas **PNS & PPPK** serta mencatat indikator **Kelebihan Bayar Gaji** (Nominal, Nomor STS, Status Belum/Sudah Setor) untuk mitigasi temuan audit BPK/Inspektorat. |
| **⏱️ Peringatan SLA Hari Kerja (Senin–Jumat)** | Menandai otomatis berkas tertunda **> 3 hari kerja (Peringatan)** dan **> 5 hari kerja (Kritis)** di Dashboard maupun tabel kerja. |
| **📜 Audit Trail & Durasi Penyelesaian** | Sheet `LOG_AKTIVITAS` merekam riwayat siapa mengubah apa & kapan, lengkap dengan tampilan *timeline* dan durasi hari kerja aktual pada Detail Berkas. |
| **🔍 Tracking Publik Tanpa Login** | Guru & ASN se-Sumatera Utara dapat melacak progres berkas menggunakan **Nama, NIP, atau ID Registrasi** (tautan dokumen internal tetap terlindungi). |
| **📊 Dashboard Pimpinan & Rekap Bulanan** | Visualisasi kategori, jenis layanan, distribusi 14 Cabang Dinas (33 Kab/Kota), ringkasan PNS/PPPK & STS, plus cetak **PDF resmi** dan **Export Excel `.xlsx`**. |
| **📥 Import Excel SKPP Massal & Auto-Rapikan** | Impor data arsip SKPP secara massal dengan deteksi duplikat (`NIP + No SKPP`), normalisasi nama Kab/Kota & tanggal serial Excel otomatis. |

---

## 📋 Cakupan Layanan Penggajian

| Kategori Utama | Jenis Layanan Spesifik |
| :--- | :--- |
| **Penghentian Gaji & SKPP** | Pensiun (BUP/APS/Uzur) · Meninggal Dunia (Gaji Terusan & UDW) · Pemberhentian (DH/TDH/Sementara) · Mutasi Keluar Instansi · CLTN |
| **Perubahan Data Gaji** | Kenaikan Gaji Berkala (KGB) · Kenaikan Pangkat (KP) · Perubahan Status (CPNS ke PNS/PPPK) · Mutasi Masuk/Pengaktifan Kembali · Tunjangan Keluarga (KP4) · Perubahan Tunjangan Jabatan |
| **Kekurangan & Gaji Susulan** | Kekurangan Gaji (Rapel) · Gaji Susulan |
| **Administrasi Gaji** | Surat Keterangan Penghasilan / Slip Gaji · Bukti Potong Pajak (1721-A2) · Perubahan Nomor Rekening Gaji · Penyesuaian Potongan Gaji |

---

## 👥 Pembagian Hak Akses (Role)

| Role | Hak Akses & Tugas |
| :--- | :--- |
| **Admin** | Akses penuh: Dashboard, Input, Edit, Update Status, Hapus Berkas, Rekap Bulanan, Import Excel SKPP, Rapikan Data, dan Kelola User. |
| **Staf Penggajian** | Input berkas baru, Checklist SOP, Cetak Resi QR, Edit data, Update Status (satuan & massal), update STS, dan Rekap Bulanan. |
| **Pimpinan** | Monitoring eksekutif (*read-only*): Dashboard rekapitulasi, pantauan SLA & STS, lihat detail berkas & audit trail, serta unduh/cetak Rekap Bulanan. |
| **Publik (ASN/Guru)** | Lacak progres tahapan berkas tanpa login via Nama, NIP, ID Registrasi, atau pindai QR Code pada Resi Digital. |

> Setiap pengguna juga dapat mengganti kata sandi secara mandiri melalui ikon **🔑 Ubah Password** di bilah profil sidebar.

---

## 🛠️ Arsitektur Sistem & Struktur File

SIDILAGA menggunakan arsitektur **Dual-Mode (Frontend Native di Vercel + Backend REST API di Google Apps Script)** yang cepat, stabil di perangkat mobile/iOS, dan hemat biaya operasional:

```text
├── index.html      # Aplikasi Web Frontend (HTML/CSS/JS + Adapter fetch() Dual-Mode)
├── code.gs         # Backend Google Apps Script (REST API doPost, Auth Salted SHA-256, Sheets & E-Arsip Drive)
├── vercel.json     # Konfigurasi security headers untuk deployment Vercel
└── .gitignore      # Melindungi file Excel/PDF data lokal agar tidak terunggah ke GitHub
```

### Struktur Sheet Database (Google Spreadsheet)
- **`DATA` (22 Kolom):** Penyimpanan utama berkas layanan, status SKPP, status PNS/PPPK, indikator STS, dan checklist SOP.
- **`LOG_AKTIVITAS` (7 Kolom):** Audit trail riwayat input, edit, pembaruan status, dan hapus berkas.
- **`USERS` (5 Kolom):** Manajemen akun dengan hashing password **Salted SHA-256** & sesi berbasis token (`CacheService`).
- **`SEKOLAH` (2 Kolom):** Master daftar satuan pendidikan SMA/SMK/SLB per Kabupaten/Kota.
- **`FEEDBACK` (11 Kolom):** Rekap hasil survei kepuasan dan masukan pengguna SIDILAGA.

### Panduan Update Singkat
- **Perubahan Tampilan / Frontend (`index.html`):** Cukup `git push` ke branch `main` — Vercel otomatis melakukan deploy ulang dalam hitungan detik.
- **Perubahan Backend (`code.gs`):** Salin ke editor Google Apps Script → **Deploy → Manage deployments → Edit → Version: New version** (`Execute as: Me`, `Who has access: Anyone`).

---

<div align="center">

**Subbagian Keuangan — Dinas Pendidikan Provinsi Sumatera Utara**  
*Jl. Teuku Cik Ditiro No. 1-D, Medan, Sumatera Utara*

</div>
