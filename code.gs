/**
 * SIDILAGA V.2.10 - Sistem Digital Layanan Gaji
 * Dinas Pendidikan Provinsi Sumatera Utara
 * Backend Google Apps Script (Sinkron 16 Kolom DATA & 5 Kolom USERS)
 *
 * Pembaruan V.2.1:
 * - Auto-increment ID Registrasi via PropertiesService (anti-duplikasi)
 * - Privasi folder Google Drive (tanpa ANYONE_WITH_LINK)
 * - Struktur folder E-Arsip otomatis: Arsip_Penggajian_Dokumen / Tahun / Bulan / Kategori
 * - Perhitungan SLA hari kerja (Senin-Jumat) untuk peringatan berkas tertunda (>3 & >5 hari kerja)
 */

const CONFIG = {
  SPREADSHEET_ID: '', // Kosongkan untuk active spreadsheet
  SHEETS: {
    USERS: 'USERS',
    DATA: 'DATA',
    SEKOLAH: 'SEKOLAH',
    FEEDBACK: 'FEEDBACK',
    LOG_AKTIVITAS: 'LOG_AKTIVITAS'
  },
  DATA_HEADERS: [
    'ID_Registrasi', 'Timestamp', 'NIP', 'Nama_Pegawai', 'Jabatan',
    'Kab_Kota', 'Asal_Sekolah_Unit', 'No_HP', 'Kategori_Utama',
    'Jenis_Layanan', 'Status', 'Tgl_SKPP', 'No_SKPP', 'Keterangan',
    'Operator_Input', 'Update_Terakhir',
    'Status_Pegawai', 'Ada_Kelebihan_Bayar', 'Nominal_Kelebihan_Bayar',
    'Nomor_STS', 'Status_Setor_STS', 'Checklist_Dokumen'
  ],
  LOG_HEADERS: [
    'Timestamp', 'ID_Registrasi', 'Aksi', 'Status_Lama', 'Status_Baru', 'Petugas', 'Catatan'
  ],
  CHECKLIST_SYARAT_MAP: {
    'Pensiun (BUP / APS / Uzur)': [
      'SK Pensiun / SK Pemberhentian',
      'Daftar Gaji Terakhir (SIMGAJI)',
      'Fotokopi KTP & Kartu Keluarga (KK)',
      'Surat Pengantar Sekolah / Cabang Dinas',
      'Surat Keterangan Bebas Hutang / TGR'
    ],
    'Meninggal Dunia (Gaji Terusan & UDW)': [
      'Akta Kematian / Surat Keterangan Meninggal',
      'SK CPNS / PNS / PPPK Terakhir',
      'Daftar Gaji Terakhir',
      'KTP, KK & Buku Nikah Ahli Waris',
      'Surat Keterangan Ahli Waris'
    ],
    'Pemberhentian (DH / TDH / Sementara)': [
      'SK Pemberhentian / SK Hukuman Disiplin',
      'Daftar Gaji Terakhir',
      'Surat Pengantar Cabang Dinas / Unit Kerja'
    ],
    'Mutasi Keluar Instansi': [
      'SK Mutasi / Pindah Tugas',
      'SPMT (Surat Pernyataan Melaksanakan Tugas)',
      'Daftar Gaji Terakhir',
      'Surat Pengantar Unit Kerja Asal'
    ],
    'Cuti di Luar Tanggungan Negara (CLTN)': [
      'SK CLTN',
      'Daftar Gaji Terakhir',
      'Surat Pengantar Unit Kerja'
    ],
    'Kenaikan Gaji Berkala (KGB)': [
      'SK KGB Terbaru',
      'SK KGB / SK Pangkat Sebelumnya',
      'Daftar Gaji Terakhir',
      'Surat Pengantar Unit Kerja'
    ],
    'Kenaikan Pangkat (KP)': [
      'SK Kenaikan Pangkat Terbaru',
      'SK Pangkat Sebelumnya',
      'Daftar Gaji Terakhir'
    ],
    'Perubahan Status (CPNS ke PNS / PPPK)': [
      'SK Pengangkatan PNS / SK PPPK',
      'SPMT & SPP',
      'Daftar Gaji / SPM Terakhir',
      'Fotokopi KTP & NPWP'
    ],
    'Mutasi Masuk / Pengaktifan Kembali': [
      'SK Mutasi Masuk / Pengaktifan Kembali',
      'SKPP dari Instansi Asal',
      'SPMT',
      'Fotokopi Buku Rekening Bank Sumut & NPWP'
    ],
    'Tunjangan Keluarga (KP4)': [
      'Formulir KP4 Terbaru (ditandatangani Kepala Unit)',
      'Fotokopi Kartu Keluarga (KK) Terbaru',
      'Buku Nikah / Akta Lahir Anak / Surat Kuliah (>21 th)'
    ],
    'Perubahan Tunjangan Jabatan': [
      'SK Pengangkatan / Pemberhentian Jabatan',
      'SPMT / SPP Jabatan',
      'Daftar Gaji Terakhir'
    ],
    'Kekurangan Gaji (Rapel)': [
      'SK Dasar (KP / KGB / Inpassing / Jabatan)',
      'Daftar Gaji Bulan Terkait',
      'Perhitungan Selisih Gaji'
    ],
    'Gaji Susulan': [
      'SK Pengangkatan / Mutasi Masuk',
      'SPMT',
      'SKPP Instansi Asal (jika mutasi)',
      'Fotokopi Buku Rekening Gaji'
    ],
    'Surat Keterangan Penghasilan / Slip Gaji': [
      'Surat Permohonan Pegawai',
      'Fotokopi SK Terakhir / Identitas NIP'
    ],
    'Bukti Potong Pajak (1721-A2)': [
      'Fotokopi NPWP / NIK Padan',
      'NIP & Daftar Gaji Tahun Pajak Terkait'
    ],
    'Perubahan Nomor Rekening Gaji': [
      'Fotokopi Buku Tabungan Bank Sumut Baru',
      'Surat Permohonan Perubahan Rekening',
      'Fotokopi KTP'
    ],
    'Penyesuaian Potongan Gaji': [
      'Surat Kuasa / Keterangan Koperasi / Bank / BPJS',
      'Rincian Angsuran atau Surat Pelunasan'
    ]
  },
  BULAN_NAMA_ID: [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ],
  BULAN_ID: [
    '01-Januari', '02-Februari', '03-Maret', '04-April',
    '05-Mei', '06-Juni', '07-Juli', '08-Agustus',
    '09-September', '10-Oktober', '11-November', '12-Desember'
  ],
  KATEGORI_LAYANAN_MAP: {
    'Penghentian Gaji & SKPP': [
      { nama: 'Pensiun (BUP / APS / Uzur)', skpp: true },
      { nama: 'Meninggal Dunia (Gaji Terusan & UDW)', skpp: true },
      { nama: 'Pemberhentian (DH / TDH / Sementara)', skpp: true },
      { nama: 'Mutasi Keluar Instansi', skpp: true },
      { nama: 'Cuti di Luar Tanggungan Negara (CLTN)', skpp: true }
    ],
    'Perubahan Data Gaji': [
      { nama: 'Kenaikan Gaji Berkala (KGB)', skpp: false },
      { nama: 'Kenaikan Pangkat (KP)', skpp: false },
      { nama: 'Perubahan Status (CPNS ke PNS / PPPK)', skpp: false },
      { nama: 'Mutasi Masuk / Pengaktifan Kembali', skpp: true },
      { nama: 'Tunjangan Keluarga (KP4)', skpp: false },
      { nama: 'Perubahan Tunjangan Jabatan', skpp: false }
    ],
    'Kekurangan & Gaji Susulan': [
      { nama: 'Kekurangan Gaji (Rapel)', skpp: false },
      { nama: 'Gaji Susulan', skpp: false }
    ],
    'Administrasi Gaji': [
      { nama: 'Surat Keterangan Penghasilan / Slip Gaji', skpp: false },
      { nama: 'Bukti Potong Pajak (1721-A2)', skpp: false },
      { nama: 'Perubahan Nomor Rekening Gaji', skpp: false },
      { nama: 'Penyesuaian Potongan Gaji', skpp: false }
    ]
  },
  OPERATOR_LIST: [
    'Wahyu Sudarmadi, A.Md',
    'Dahlia Istiqma, S.E.',
    'Hendra Gunawan',
    'Heri Pribadi Nasution',
    'Amir Hakim, S.Kom',
    'Ranni Simanjuntak, S.Kom',
    'Mustafa Amrullah'
  ],
  SATUAN_KERJA_MAP: {
    'Cabang Dinas Wilayah I': ['Kota Medan', 'Kabupaten Deli Serdang'],
    'Cabang Dinas Wilayah II': ['Kota Binjai', 'Kabupaten Langkat'],
    'Cabang Dinas Wilayah III': ['Kabupaten Serdang Bedagai', 'Kota Tebing Tinggi'],
    'Cabang Dinas Wilayah IV': ['Kabupaten Karo', 'Kabupaten Dairi', 'Kabupaten Pakpak Bharat'],
    'Cabang Dinas Wilayah V': ['Kabupaten Batubara', 'Kabupaten Asahan', 'Kota Tanjungbalai'],
    'Cabang Dinas Wilayah VI': ['Kota Pematang Siantar', 'Kabupaten Simalungun'],
    'Cabang Dinas Wilayah VII': ['Kabupaten Labuhan Batu', 'Kabupaten Labuhan Batu Utara', 'Kabupaten Labuhan Batu Selatan'],
    'Cabang Dinas Wilayah VIII': ['Kabupaten Toba', 'Kabupaten Samosir'],
    'Cabang Dinas Wilayah IX': ['Kabupaten Humbang Hasundutan', 'Kabupaten Tapanuli Utara'],
    'Cabang Dinas Wilayah X': ['Kabupaten Tapanuli Tengah', 'Kota Sibolga'],
    'Cabang Dinas Wilayah XI': ['Kabupaten Tapanuli Selatan', 'Kabupaten Mandailing Natal', 'Kota Padangsidempuan'],
    'Cabang Dinas Wilayah XII': ['Kabupaten Padang Lawas', 'Kabupaten Padang Lawas Utara'],
    'Cabang Dinas Wilayah XIII': ['Kabupaten Nias', 'Kabupaten Nias Utara', 'Kota Gunungsitoli'],
    'Cabang Dinas Wilayah XIV': ['Kabupaten Nias Barat', 'Kabupaten Nias Selatan'],
    'Dinas Pendidikan Provinsi Sumatera Utara': [],
    'UPTD TIKP Dinas Pendidikan Provinsi Sumatera Utara': []
  },
  KAB_KOTA_LIST: [
    'Kota Medan', 'Kabupaten Deli Serdang',
    'Kota Binjai', 'Kabupaten Langkat',
    'Kabupaten Serdang Bedagai', 'Kota Tebing Tinggi',
    'Kabupaten Karo', 'Kabupaten Dairi', 'Kabupaten Pakpak Bharat',
    'Kabupaten Batubara', 'Kabupaten Asahan', 'Kota Tanjungbalai',
    'Kota Pematang Siantar', 'Kabupaten Simalungun',
    'Kabupaten Labuhan Batu', 'Kabupaten Labuhan Batu Utara', 'Kabupaten Labuhan Batu Selatan',
    'Kabupaten Toba', 'Kabupaten Samosir',
    'Kabupaten Humbang Hasundutan', 'Kabupaten Tapanuli Utara',
    'Kabupaten Tapanuli Tengah', 'Kota Sibolga',
    'Kabupaten Tapanuli Selatan', 'Kabupaten Mandailing Natal', 'Kota Padangsidempuan',
    'Kabupaten Padang Lawas', 'Kabupaten Padang Lawas Utara',
    'Kabupaten Nias', 'Kabupaten Nias Utara', 'Kota Gunungsitoli',
    'Kabupaten Nias Barat', 'Kabupaten Nias Selatan'
  ],
  SESSION_DURATION: 21600 // 6 jam
};

// ============================================================
// ENTRY POINT & HELPERS
// ============================================================
function doGet(e) {
  // Health check ringan jika diakses dengan ?api=ping
  if (e && e.parameter && e.parameter.api === 'ping') {
    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      app: 'SIDILAGA',
      timestamp: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss')
    })).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('SIDILAGA - Sistem Digital Layanan Gaji | Disdikprovsu')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ============================================================
// REST JSON API ROUTER (UNTUK FRONTEND NATIVE VERCEL VIA FETCH)
// ============================================================
const API_ALLOWED_ACTIONS = {
  initializeSheets: initializeSheets,
  login: login,
  logout: logout,
  checkSession: checkSession,
  changeOwnPassword: changeOwnPassword,
  getAllUsers: getAllUsers,
  addUser: addUser,
  deleteUser: deleteUser,
  resetPassword: resetPassword,
  getFormOptions: getFormOptions,
  getSekolahByKabKota: getSekolahByKabKota,
  lookupNipInfo: lookupNipInfo,
  submitData: submitData,
  getAllData: getAllData,
  updateDataStatus: updateDataStatus,
  editData: editData,
  batchUpdateStatus: batchUpdateStatus,
  deleteData: deleteData,
  getAuditLogById: getAuditLogById,
  getExistingSkppKeys: getExistingSkppKeys,
  importSkppBatch: importSkppBatch,
  repairExistingData: repairExistingData,
  getDashboardStats: getDashboardStats,
  getMonthlyRecapData: getMonthlyRecapData,
  searchPublicData: searchPublicData,
  submitFeedback: submitFeedback
};

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
    if (!rawBody) {
      return jsonResponse({ ok: false, error: 'Request body kosong.' });
    }
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch (parseErr) {
      return jsonResponse({ ok: false, error: 'Format JSON request tidak valid.' });
    }

    const action = String((body && body.action) || '').trim();
    const args = Array.isArray(body && body.args) ? body.args : [];

    if (!action || !Object.prototype.hasOwnProperty.call(API_ALLOWED_ACTIONS, action)) {
      return jsonResponse({ ok: false, error: 'Endpoint API tidak dikenal atau tidak diizinkan: ' + action });
    }

    const handler = API_ALLOWED_ACTIONS[action];
    const result = handler.apply(null, args);
    return jsonResponse({ ok: true, result: result });
  } catch (err) {
    Logger.log('doPost error: ' + err.message);
    return jsonResponse({ ok: false, error: 'Kesalahan server: ' + err.message });
  }
}

function getSpreadsheet() {
  return CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet(name) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  return sheet;
}

function ensureDataExtendedHeaders(dataSheet) {
  if (dataSheet.getLastRow() === 0) {
    dataSheet.appendRow(CONFIG.DATA_HEADERS);
    return;
  }
  const curCols = dataSheet.getLastColumn();
  if (curCols < CONFIG.DATA_HEADERS.length) {
    const missingCount = CONFIG.DATA_HEADERS.length - curCols;
    const missingHeaders = CONFIG.DATA_HEADERS.slice(curCols);
    dataSheet.getRange(1, curCols + 1, 1, missingCount).setValues([missingHeaders]);
  }
}

function ensureLogSheet() {
  const sheet = getOrCreateSheet(CONFIG.SHEETS.LOG_AKTIVITAS);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CONFIG.LOG_HEADERS);
  }
  return sheet;
}

function appendAuditLogs(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  try {
    const logSheet = ensureLogSheet();
    const startRow = logSheet.getLastRow() + 1;
    const rows = entries.map(e => [
      "'" + String(e.timestamp || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss')),
      String(e.id || '').trim(),
      String(e.aksi || 'Aktivitas').trim(),
      String(e.statusLama || '-').trim(),
      String(e.statusBaru || '-').trim(),
      String(e.petugas || 'Sistem').trim(),
      String(e.catatan || '').trim()
    ]);
    logSheet.getRange(startRow, 1, rows.length, 7).setValues(rows);
  } catch (err) {
    Logger.log('appendAuditLogs error: ' + err.message);
  }
}

function parseChecklistSafe(rawVal) {
  if (Array.isArray(rawVal)) return rawVal.map(x => String(x || '').trim()).filter(Boolean);
  const s = String(rawVal || '').trim();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean);
  } catch (e) {
    return s.split(';').map(x => x.trim()).filter(Boolean);
  }
  return [];
}

function serializeChecklist(list) {
  const arr = parseChecklistSafe(list);
  return arr.length > 0 ? JSON.stringify(arr) : '';
}

function normalizeNominalDigits(val) {
  const clean = String(val === undefined || val === null ? '' : val).replace(/\D/g, '');
  return clean ? parseInt(clean, 10) : 0;
}

function initializeSheets() {
  const usersSheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
  if (usersSheet.getLastRow() === 0) {
    usersSheet.appendRow(['Username', 'Password', 'Nama_Lengkap', 'Role', 'Status']);
    usersSheet.appendRow(['admin', hashPassword('admin123'), 'Administrator', 'admin', 'Aktif']);
  }

  const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
  ensureDataExtendedHeaders(dataSheet);

  const feedbackSheet = getOrCreateSheet(CONFIG.SHEETS.FEEDBACK);
  if (feedbackSheet.getLastRow() === 0) {
    feedbackSheet.appendRow([
      'Timestamp', 'Peran', 'Unit_Kerja', 'Kemudahan_Akses', 'Tampilan_UI',
      'Fitur_Pelacakan', 'Kecepatan_Sistem', 'Fitur_Membantu',
      'Kendala', 'Saran', 'Rekomendasi'
    ]);
  }

  const sekolahSheet = getOrCreateSheet(CONFIG.SHEETS.SEKOLAH);
  if (sekolahSheet.getLastRow() === 0) {
    sekolahSheet.appendRow(['Kab_Kota', 'Nama_Sekolah']);
  }

  ensureLogSheet();
  return { status: 'ok' };
}

function unauthorizedResponse() {
  return {
    status: 'error',
    code: 'UNAUTHORIZED',
    message: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.'
  };
}

function normalizeStatusValue(rawStatus) {
  const st = String(rawStatus || '').trim();
  if (!st || st === 'Pending') return 'Menunggu Verifikasi';
  if (st === 'Diterima') return 'Selesai';
  if (st === 'Ditolak') return 'Revisi (TMS)';
  return st;
}

function extractDokumenUrl(ket) {
  const match = String(ket || '').match(/https?:\/\/[^\s|]+/);
  return match ? match[0] : '';
}

function stripDokumenUrl(ket) {
  return String(ket || '')
    .replace(/\s*\|\s*Dokumen:\s*https?:\/\/[^\s|]+/gi, '')
    .replace(/Dokumen:\s*https?:\/\/[^\s|]+/gi, '')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .trim();
}

function mergeKeteranganWithDoc(newCleanKet, existingRawKet) {
  const cleanNew = stripDokumenUrl(newCleanKet);
  const existingUrl = extractDokumenUrl(existingRawKet);
  const newExplicitUrl = extractDokumenUrl(newCleanKet);
  const finalUrl = newExplicitUrl || existingUrl;
  if (!finalUrl) return cleanNew;
  return cleanNew ? `${cleanNew} | Dokumen: ${finalUrl}` : `Dokumen: ${finalUrl}`;
}

function formatBulanIndonesia(dateObj) {
  const bulan = CONFIG.BULAN_NAMA_ID[dateObj.getMonth()] || '';
  return `${bulan} ${dateObj.getFullYear()}`.trim();
}

function isValidCalendarDate(yr, mon1Based, day) {
  if (mon1Based < 1 || mon1Based > 12 || day < 1 || day > 31) return false;
  const d = new Date(yr, mon1Based - 1, day);
  return d.getFullYear() === yr && d.getMonth() === (mon1Based - 1) && d.getDate() === day;
}

const BULAN_MAP_PARSE = {
  'januari': 0, 'jan': 0, 'january': 0,
  'februari': 1, 'feb': 1, 'pebruari': 1, 'february': 1,
  'maret': 2, 'mar': 2, 'march': 2,
  'april': 3, 'apr': 3,
  'mei': 4, 'may': 4,
  'juni': 5, 'jun': 5, 'june': 5,
  'juli': 6, 'jul': 6, 'july': 6,
  'agustus': 7, 'agt': 7, 'agu': 7, 'aug': 7, 'august': 7,
  'september': 8, 'sep': 8, 'sept': 8,
  'oktober': 9, 'okt': 9, 'oct': 9, 'october': 9,
  'november': 10, 'nov': 10, 'nop': 10, 'nopember': 10,
  'desember': 11, 'des': 11, 'dec': 11, 'december': 11
};

function parseDateSafe(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;

  // 1. Excel / Google Sheets serial number (baik number maupun string angka 5 digit)
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    return new Date(Math.round((val - 25569) * 86400 * 1000));
  }
  const s = String(val).trim().replace(/^'+/, '');
  if (!s) return null;

  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const num = parseFloat(s);
    if (num > 25000 && num < 80000) {
      return new Date(Math.round((num - 25569) * 86400 * 1000));
    }
  }

  // 2. ISO yyyy-MM-dd atau yyyy/MM/dd (opsional HH:mm:ss)
  const ymd = s.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (ymd) {
    const yr = Number(ymd[1]), mon = Number(ymd[2]), day = Number(ymd[3]);
    if (isValidCalendarDate(yr, mon, day)) {
      return new Date(yr, mon - 1, day, Number(ymd[4] || 0), Number(ymd[5] || 0), Number(ymd[6] || 0));
    }
    return null;
  }

  // 3. Format Indonesia dd/MM/yyyy, dd-MM-yyyy, dd.MM.yyyy (opsional HH:mm:ss, termasuk tahun 2 digit)
  const dmy = s.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    let day = Number(dmy[1]);
    let mon = Number(dmy[2]);
    let yr = Number(dmy[3]);
    if (yr < 100) yr += (yr >= 50 ? 1900 : 2000);
    // Jika angka kedua > 12 (format US MM/dd/yyyy), tukar otomatis
    if (mon > 12 && day <= 12) {
      const tmp = day; day = mon; mon = tmp;
    }
    if (isValidCalendarDate(yr, mon, day)) {
      return new Date(yr, mon - 1, day, Number(dmy[4] || 0), Number(dmy[5] || 0), Number(dmy[6] || 0));
    }
    return null;
  }

  // 4. Format teks bulan Indonesia/Inggris: "15 Januari 2026" atau "28 Feb 2026"
  const txtMatch = s.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{2,4})/);
  if (txtMatch && BULAN_MAP_PARSE[txtMatch[2]] !== undefined) {
    let yr = Number(txtMatch[3]);
    if (yr < 100) yr += (yr >= 50 ? 1900 : 2000);
    const mon1 = BULAN_MAP_PARSE[txtMatch[2]] + 1;
    const day = Number(txtMatch[1]);
    if (isValidCalendarDate(yr, mon1, day)) {
      return new Date(yr, mon1 - 1, day);
    }
    return null;
  }

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatDateId(val, keepTime) {
  const s = String(val === undefined || val === null ? '' : val).trim();
  if (!s) return '';
  const d = parseDateSafe(val);
  if (!d) return s;
  if (keepTime) {
    const tMatch = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    if (tMatch) return Utilities.formatDate(d, 'Asia/Jakarta', 'dd/MM/yyyy') + ' ' + tMatch[1];
  }
  return Utilities.formatDate(d, 'Asia/Jakarta', 'dd/MM/yyyy');
}

const KAB_KOTA_ALIAS_MAP = {
  'medan': 'Kota Medan',
  'kotamedan': 'Kota Medan',
  'deliserdang': 'Kabupaten Deli Serdang',
  'kabdeliserdang': 'Kabupaten Deli Serdang',
  'kabupatendeliserdang': 'Kabupaten Deli Serdang',
  'binjai': 'Kota Binjai',
  'kotabinjai': 'Kota Binjai',
  'langkat': 'Kabupaten Langkat',
  'kablangkat': 'Kabupaten Langkat',
  'kabupatenlangkat': 'Kabupaten Langkat',
  'serdangbedagai': 'Kabupaten Serdang Bedagai',
  'sergai': 'Kabupaten Serdang Bedagai',
  'kabserdangbedagai': 'Kabupaten Serdang Bedagai',
  'kabupatenserdangbedagai': 'Kabupaten Serdang Bedagai',
  'tebingtinggi': 'Kota Tebing Tinggi',
  'kotatebingtinggi': 'Kota Tebing Tinggi',
  'karo': 'Kabupaten Karo',
  'tanahkaro': 'Kabupaten Karo',
  'kabkaro': 'Kabupaten Karo',
  'kabupatenkaro': 'Kabupaten Karo',
  'dairi': 'Kabupaten Dairi',
  'kabdairi': 'Kabupaten Dairi',
  'kabupatendairi': 'Kabupaten Dairi',
  'pakpakbharat': 'Kabupaten Pakpak Bharat',
  'pakpakbarat': 'Kabupaten Pakpak Bharat',
  'kabpakpakbharat': 'Kabupaten Pakpak Bharat',
  'kabupatenpakpakbharat': 'Kabupaten Pakpak Bharat',
  'batubara': 'Kabupaten Batubara',
  'kabbatubara': 'Kabupaten Batubara',
  'kabupatenbatubara': 'Kabupaten Batubara',
  'asahan': 'Kabupaten Asahan',
  'kabasahan': 'Kabupaten Asahan',
  'kabupatenasahan': 'Kabupaten Asahan',
  'tanjungbalai': 'Kota Tanjungbalai',
  'kotatanjungbalai': 'Kota Tanjungbalai',
  'pematangsiantar': 'Kota Pematang Siantar',
  'siantar': 'Kota Pematang Siantar',
  'kotapematangsiantar': 'Kota Pematang Siantar',
  'kotasiantar': 'Kota Pematang Siantar',
  'simalungun': 'Kabupaten Simalungun',
  'kabsimalungun': 'Kabupaten Simalungun',
  'kabupatensimalungun': 'Kabupaten Simalungun',
  'labuhanbatu': 'Kabupaten Labuhan Batu',
  'kablabuhanbatu': 'Kabupaten Labuhan Batu',
  'kabupatenlabuhanbatu': 'Kabupaten Labuhan Batu',
  'labuhanbatuutara': 'Kabupaten Labuhan Batu Utara',
  'labura': 'Kabupaten Labuhan Batu Utara',
  'kablabura': 'Kabupaten Labuhan Batu Utara',
  'kablabuhanbatuutara': 'Kabupaten Labuhan Batu Utara',
  'kabupatenlabuhanbatuutara': 'Kabupaten Labuhan Batu Utara',
  'labuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan',
  'labusel': 'Kabupaten Labuhan Batu Selatan',
  'kablabusel': 'Kabupaten Labuhan Batu Selatan',
  'kablabuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan',
  'kabupatenlabuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan',
  'toba': 'Kabupaten Toba',
  'tobasamosir': 'Kabupaten Toba',
  'tobasa': 'Kabupaten Toba',
  'kabtoba': 'Kabupaten Toba',
  'kabtobasamosir': 'Kabupaten Toba',
  'kabupatentoba': 'Kabupaten Toba',
  'kabupatentobasamosir': 'Kabupaten Toba',
  'samosir': 'Kabupaten Samosir',
  'kabsamosir': 'Kabupaten Samosir',
  'kabupatensamosir': 'Kabupaten Samosir',
  'humbanghasundutan': 'Kabupaten Humbang Hasundutan',
  'humbahas': 'Kabupaten Humbang Hasundutan',
  'kabhumbahas': 'Kabupaten Humbang Hasundutan',
  'kabhumbanghasundutan': 'Kabupaten Humbang Hasundutan',
  'kabupatenhumbanghasundutan': 'Kabupaten Humbang Hasundutan',
  'tapanuliutara': 'Kabupaten Tapanuli Utara',
  'taput': 'Kabupaten Tapanuli Utara',
  'kabtaput': 'Kabupaten Tapanuli Utara',
  'kabtapanuliutara': 'Kabupaten Tapanuli Utara',
  'kabupatentapanuliutara': 'Kabupaten Tapanuli Utara',
  'tapanulitengah': 'Kabupaten Tapanuli Tengah',
  'tapteng': 'Kabupaten Tapanuli Tengah',
  'kabtapteng': 'Kabupaten Tapanuli Tengah',
  'kabtapanulitengah': 'Kabupaten Tapanuli Tengah',
  'kabupatentapanulitengah': 'Kabupaten Tapanuli Tengah',
  'sibolga': 'Kota Sibolga',
  'kotasibolga': 'Kota Sibolga',
  'tapanuliselatan': 'Kabupaten Tapanuli Selatan',
  'tapsel': 'Kabupaten Tapanuli Selatan',
  'kabtapsel': 'Kabupaten Tapanuli Selatan',
  'kabtapanuliselatan': 'Kabupaten Tapanuli Selatan',
  'kabupatentapanuliselatan': 'Kabupaten Tapanuli Selatan',
  'mandailingnatal': 'Kabupaten Mandailing Natal',
  'madina': 'Kabupaten Mandailing Natal',
  'kabmadina': 'Kabupaten Mandailing Natal',
  'kabmandailingnatal': 'Kabupaten Mandailing Natal',
  'kabupatenmandailingnatal': 'Kabupaten Mandailing Natal',
  'padangsidempuan': 'Kota Padangsidempuan',
  'padangsidimpuan': 'Kota Padangsidempuan',
  'sidempuan': 'Kota Padangsidempuan',
  'sidimpuan': 'Kota Padangsidempuan',
  'kotapadangsidempuan': 'Kota Padangsidempuan',
  'kotapadangsidimpuan': 'Kota Padangsidempuan',
  'padanglawas': 'Kabupaten Padang Lawas',
  'palas': 'Kabupaten Padang Lawas',
  'kabpalas': 'Kabupaten Padang Lawas',
  'kabpadanglawas': 'Kabupaten Padang Lawas',
  'kabupatenpadanglawas': 'Kabupaten Padang Lawas',
  'padanglawasutara': 'Kabupaten Padang Lawas Utara',
  'paluta': 'Kabupaten Padang Lawas Utara',
  'kabpaluta': 'Kabupaten Padang Lawas Utara',
  'kabpadanglawasutara': 'Kabupaten Padang Lawas Utara',
  'kabupatenpadanglawasutara': 'Kabupaten Padang Lawas Utara',
  'nias': 'Kabupaten Nias',
  'kabnias': 'Kabupaten Nias',
  'kabupatennias': 'Kabupaten Nias',
  'niasutara': 'Kabupaten Nias Utara',
  'nisut': 'Kabupaten Nias Utara',
  'kabnisut': 'Kabupaten Nias Utara',
  'kabniasutara': 'Kabupaten Nias Utara',
  'kabupatenniasutara': 'Kabupaten Nias Utara',
  'gunungsitoli': 'Kota Gunungsitoli',
  'kotagunungsitoli': 'Kota Gunungsitoli',
  'niasbarat': 'Kabupaten Nias Barat',
  'nibar': 'Kabupaten Nias Barat',
  'kabnibar': 'Kabupaten Nias Barat',
  'kabniasbarat': 'Kabupaten Nias Barat',
  'kabupatenniasbarat': 'Kabupaten Nias Barat',
  'niasselatan': 'Kabupaten Nias Selatan',
  'nisel': 'Kabupaten Nias Selatan',
  'kabnisel': 'Kabupaten Nias Selatan',
  'kabniasselatan': 'Kabupaten Nias Selatan',
  'kabupatenniasselatan': 'Kabupaten Nias Selatan'
};

function normalizeKabKotaName(raw) {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  const compact = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (KAB_KOTA_ALIAS_MAP[compact]) return KAB_KOTA_ALIAS_MAP[compact];

  // Fallback jika ada imbuhan/typo ringan seperti "Kabupaten Asahan " atau "Kota. Medan"
  const stripped = compact.replace(/^(kabupaten|kab|kota)/, '');
  if (KAB_KOTA_ALIAS_MAP[stripped]) return KAB_KOTA_ALIAS_MAP[stripped];

  return s;
}

const KECAMATAN_KOTA_HINTS = [
  ['pematang siantar', 'Kota Pematang Siantar'],
  ['padangsidimpuan', 'Kota Padangsidempuan'], ['padangsidempuan', 'Kota Padangsidempuan'], ['padang sidempuan', 'Kota Padangsidempuan'], ['padang sidimpuan', 'Kota Padangsidempuan'],
  ['gunungsitoli', 'Kota Gunungsitoli'], ['gunung sitoli', 'Kota Gunungsitoli'],
  ['tanjungbalai', 'Kota Tanjungbalai'], ['tanjung balai', 'Kota Tanjungbalai'],
  ['tebing tinggi', 'Kota Tebing Tinggi'], ['tebingtinggi', 'Kota Tebing Tinggi'],
  ['sibolga', 'Kota Sibolga'],
  ['binjai', 'Kota Binjai'],
  ['medan', 'Kota Medan'],
  ['deli serdang', 'Kabupaten Deli Serdang'], ['lubuk pakam', 'Kabupaten Deli Serdang'], ['pancur batu', 'Kabupaten Deli Serdang'], ['tanjung morawa', 'Kabupaten Deli Serdang'], ['percut', 'Kabupaten Deli Serdang'], ['batang kuis', 'Kabupaten Deli Serdang'], ['stm hilir', 'Kabupaten Deli Serdang'], ['stm hulu', 'Kabupaten Deli Serdang'], ['galang', 'Kabupaten Deli Serdang'], ['beringin', 'Kabupaten Deli Serdang'], ['pantai labu', 'Kabupaten Deli Serdang'], ['bangun purba', 'Kabupaten Deli Serdang'], ['biru-biru', 'Kabupaten Deli Serdang'], ['hamparan perak', 'Kabupaten Deli Serdang'], ['labuhan deli', 'Kabupaten Deli Serdang'], ['sunggal', 'Kabupaten Deli Serdang'], ['patumbak', 'Kabupaten Deli Serdang'], ['sibolangit', 'Kabupaten Deli Serdang'], ['namorambe', 'Kabupaten Deli Serdang'],
  ['langkat', 'Kabupaten Langkat'], ['stabat', 'Kabupaten Langkat'], ['tanjung pura', 'Kabupaten Langkat'], ['pangkalan brandan', 'Kabupaten Langkat'], ['pangkalan susu', 'Kabupaten Langkat'], ['kuala', 'Kabupaten Langkat'], ['hinai', 'Kabupaten Langkat'], ['gebang', 'Kabupaten Langkat'], ['besitang', 'Kabupaten Langkat'], ['babalan', 'Kabupaten Langkat'], ['bohorok', 'Kabupaten Langkat'], ['bahorok', 'Kabupaten Langkat'],
  ['serdang bedagai', 'Kabupaten Serdang Bedagai'], ['sergai', 'Kabupaten Serdang Bedagai'], ['sei rampah', 'Kabupaten Serdang Bedagai'], ['perbaungan', 'Kabupaten Serdang Bedagai'], ['tanjung beringin', 'Kabupaten Serdang Bedagai'], ['dolok masihul', 'Kabupaten Serdang Bedagai'], ['teluk mengkudu', 'Kabupaten Serdang Bedagai'], ['pantai cermin', 'Kabupaten Serdang Bedagai'], ['sipispis', 'Kabupaten Serdang Bedagai'], ['bandar khalipah', 'Kabupaten Serdang Bedagai'],
  ['karo', 'Kabupaten Karo'], ['kabanjahe', 'Kabupaten Karo'], ['berastagi', 'Kabupaten Karo'], ['tigapanah', 'Kabupaten Karo'], ['tiga binanga', 'Kabupaten Karo'], ['merek', 'Kabupaten Karo'], ['barusjahe', 'Kabupaten Karo'], ['munthe', 'Kabupaten Karo'],
  ['dairi', 'Kabupaten Dairi'], ['sidikalang', 'Kabupaten Dairi'], ['sumbul', 'Kabupaten Dairi'], ['tigalingga', 'Kabupaten Dairi'], ['parongil', 'Kabupaten Dairi'], ['silima pungga', 'Kabupaten Dairi'],
  ['pakpak bharat', 'Kabupaten Pakpak Bharat'], ['pakpak barat', 'Kabupaten Pakpak Bharat'], ['salak', 'Kabupaten Pakpak Bharat'], ['sitellu tali', 'Kabupaten Pakpak Bharat'],
  ['batubara', 'Kabupaten Batubara'], ['batu bara', 'Kabupaten Batubara'], ['lima puluh', 'Kabupaten Batubara'], ['talawi', 'Kabupaten Batubara'], ['air putih', 'Kabupaten Batubara'], ['medang deras', 'Kabupaten Batubara'], ['sei suka', 'Kabupaten Batubara'], ['tanjung tiram', 'Kabupaten Batubara'],
  ['asahan', 'Kabupaten Asahan'], ['kisaran', 'Kabupaten Asahan'], ['meranti', 'Kabupaten Asahan'], ['air joman', 'Kabupaten Asahan'], ['bandar pulau', 'Kabupaten Asahan'], ['pulau rakyat', 'Kabupaten Asahan'], ['aek kuasan', 'Kabupaten Asahan'], ['sei kepayang', 'Kabupaten Asahan'], ['bunto pane', 'Kabupaten Asahan'], ['buntu pane', 'Kabupaten Asahan'],
  ['simalungun', 'Kabupaten Simalungun'], ['pematang raya', 'Kabupaten Simalungun'], ['perdagangan', 'Kabupaten Simalungun'], ['parapat', 'Kabupaten Simalungun'], ['tanah jawa', 'Kabupaten Simalungun'], ['bosar maligas', 'Kabupaten Simalungun'], ['dolok batu nanggar', 'Kabupaten Simalungun'], ['bandar masilam', 'Kabupaten Simalungun'], ['bandar huluan', 'Kabupaten Simalungun'], ['panei', 'Kabupaten Simalungun'], ['sidamanik', 'Kabupaten Simalungun'], ['saribudolok', 'Kabupaten Simalungun'], ['purba', 'Kabupaten Simalungun'],
  ['labuhan batu utara', 'Kabupaten Labuhan Batu Utara'], ['labuhanbatu utara', 'Kabupaten Labuhan Batu Utara'], ['labura', 'Kabupaten Labuhan Batu Utara'], ['aek kanopan', 'Kabupaten Labuhan Batu Utara'], ['kualuh', 'Kabupaten Labuhan Batu Utara'], ['marbau', 'Kabupaten Labuhan Batu Utara'], ['na ix-x', 'Kabupaten Labuhan Batu Utara'], ['aek natas', 'Kabupaten Labuhan Batu Utara'],
  ['labuhan batu selatan', 'Kabupaten Labuhan Batu Selatan'], ['labuhanbatu selatan', 'Kabupaten Labuhan Batu Selatan'], ['labusel', 'Kabupaten Labuhan Batu Selatan'], ['kotapinang', 'Kabupaten Labuhan Batu Selatan'], ['kota pinang', 'Kabupaten Labuhan Batu Selatan'], ['torgamba', 'Kabupaten Labuhan Batu Selatan'], ['kampung rakyat', 'Kabupaten Labuhan Batu Selatan'], ['sungai kanan', 'Kabupaten Labuhan Batu Selatan'], ['silangkitang', 'Kabupaten Labuhan Batu Selatan'],
  ['labuhan batu', 'Kabupaten Labuhan Batu'], ['labuhanbatu', 'Kabupaten Labuhan Batu'], ['rantau utara', 'Kabupaten Labuhan Batu'], ['rantau selatan', 'Kabupaten Labuhan Batu'], ['rantauprapat', 'Kabupaten Labuhan Batu'], ['rantau prapat', 'Kabupaten Labuhan Batu'], ['bilah', 'Kabupaten Labuhan Batu'], ['panai', 'Kabupaten Labuhan Batu'], ['pangkatan', 'Kabupaten Labuhan Batu'],
  ['toba samosir', 'Kabupaten Toba'], ['tobasa', 'Kabupaten Toba'], ['balige', 'Kabupaten Toba'], ['laguboti', 'Kabupaten Toba'], ['porsea', 'Kabupaten Toba'], ['habinsaran', 'Kabupaten Toba'], ['lumban julu', 'Kabupaten Toba'], ['siantar narumonda', 'Kabupaten Toba'], ['ajiba', 'Kabupaten Toba'], ['uluan', 'Kabupaten Toba'], ['silaen', 'Kabupaten Toba'], ['borbor', 'Kabupaten Toba'], ['toba', 'Kabupaten Toba'],
  ['samosir', 'Kabupaten Samosir'], ['pangururan', 'Kabupaten Samosir'], ['simanindo', 'Kabupaten Samosir'], ['onan runggu', 'Kabupaten Samosir'], ['nainggolan', 'Kabupaten Samosir'], ['palipi', 'Kabupaten Samosir'], ['ronggur nihuta', 'Kabupaten Samosir'], ['harian', 'Kabupaten Samosir'],
  ['humbang hasundutan', 'Kabupaten Humbang Hasundutan'], ['humbahas', 'Kabupaten Humbang Hasundutan'], ['doloksanggul', 'Kabupaten Humbang Hasundutan'], ['dolok sanggul', 'Kabupaten Humbang Hasundutan'], ['bakti raja', 'Kabupaten Humbang Hasundutan'], ['baktiraja', 'Kabupaten Humbang Hasundutan'], ['lintongnihuta', 'Kabupaten Humbang Hasundutan'], ['lintong nihuta', 'Kabupaten Humbang Hasundutan'], ['parlilitan', 'Kabupaten Humbang Hasundutan'], ['pollung', 'Kabupaten Humbang Hasundutan'], ['pakkat', 'Kabupaten Humbang Hasundutan'], ['sijamapolang', 'Kabupaten Humbang Hasundutan'], ['tarabintang', 'Kabupaten Humbang Hasundutan'],
  ['tapanuli utara', 'Kabupaten Tapanuli Utara'], ['taput', 'Kabupaten Tapanuli Utara'], ['tarutung', 'Kabupaten Tapanuli Utara'], ['siborongborong', 'Kabupaten Tapanuli Utara'], ['siborong-borong', 'Kabupaten Tapanuli Utara'], ['sipoholon', 'Kabupaten Tapanuli Utara'], ['pahae', 'Kabupaten Tapanuli Utara'], ['garoga', 'Kabupaten Tapanuli Utara'], ['muara', 'Kabupaten Tapanuli Utara'], ['pagaran', 'Kabupaten Tapanuli Utara'], ['parmonangan', 'Kabupaten Tapanuli Utara'], ['pangaribuan', 'Kabupaten Tapanuli Utara'], ['sipahutar', 'Kabupaten Tapanuli Utara'], ['adiankoting', 'Kabupaten Tapanuli Utara'],
  ['tapanuli tengah', 'Kabupaten Tapanuli Tengah'], ['tapteng', 'Kabupaten Tapanuli Tengah'], ['pandan', 'Kabupaten Tapanuli Tengah'], ['barus', 'Kabupaten Tapanuli Tengah'], ['sorkam', 'Kabupaten Tapanuli Tengah'], ['pinangsori', 'Kabupaten Tapanuli Tengah'], ['tukka', 'Kabupaten Tapanuli Tengah'], ['mandua', 'Kabupaten Tapanuli Tengah'], ['kolang', 'Kabupaten Tapanuli Tengah'], ['tapian nauli', 'Kabupaten Tapanuli Tengah'], ['sibabangun', 'Kabupaten Tapanuli Tengah'], ['lumut', 'Kabupaten Tapanuli Tengah'],
  ['tapanuli selatan', 'Kabupaten Tapanuli Selatan'], ['tapsel', 'Kabupaten Tapanuli Selatan'], ['sipirok', 'Kabupaten Tapanuli Selatan'], ['batang toru', 'Kabupaten Tapanuli Selatan'], ['batangtoru', 'Kabupaten Tapanuli Selatan'], ['angkola', 'Kabupaten Tapanuli Selatan'], ['tantom', 'Kabupaten Tapanuli Selatan'], ['sayur matinggi', 'Kabupaten Tapanuli Selatan'], ['marancar', 'Kabupaten Tapanuli Selatan'], ['saipar dolok', 'Kabupaten Tapanuli Selatan'], ['arse', 'Kabupaten Tapanuli Selatan'], ['aek bilah', 'Kabupaten Tapanuli Selatan'],
  ['mandailing natal', 'Kabupaten Mandailing Natal'], ['madina', 'Kabupaten Mandailing Natal'], ['panyabungan', 'Kabupaten Mandailing Natal'], ['kotanopan', 'Kabupaten Mandailing Natal'], ['natal', 'Kabupaten Mandailing Natal'], ['siabu', 'Kabupaten Mandailing Natal'], ['batang natal', 'Kabupaten Mandailing Natal'], ['muara sipongi', 'Kabupaten Mandailing Natal'], ['lingga bayu', 'Kabupaten Mandailing Natal'], ['batahan', 'Kabupaten Mandailing Natal'], ['sinunukan', 'Kabupaten Mandailing Natal'],
  ['padang lawas utara', 'Kabupaten Padang Lawas Utara'], ['paluta', 'Kabupaten Padang Lawas Utara'], ['gunung tua', 'Kabupaten Padang Lawas Utara'], ['gunungtua', 'Kabupaten Padang Lawas Utara'], ['padang bolak', 'Kabupaten Padang Lawas Utara'], ['portibi', 'Kabupaten Padang Lawas Utara'], ['dolok sigompulon', 'Kabupaten Padang Lawas Utara'], ['halongonan', 'Kabupaten Padang Lawas Utara'], ['simangambat', 'Kabupaten Padang Lawas Utara'], ['batang onang', 'Kabupaten Padang Lawas Utara'],
  ['padang lawas', 'Kabupaten Padang Lawas'], ['palas', 'Kabupaten Padang Lawas'], ['sibuhuan', 'Kabupaten Padang Lawas'], ['barumun', 'Kabupaten Padang Lawas'], ['sosa', 'Kabupaten Padang Lawas'], ['hutaraja tinggi', 'Kabupaten Padang Lawas'], ['ulu barumun', 'Kabupaten Padang Lawas'], ['lubuk barumun', 'Kabupaten Padang Lawas'], ['aek nabara barumun', 'Kabupaten Padang Lawas'], ['sihapas', 'Kabupaten Padang Lawas'],
  ['nias utara', 'Kabupaten Nias Utara'], ['nisut', 'Kabupaten Nias Utara'], ['lotu', 'Kabupaten Nias Utara'], ['sawo', 'Kabupaten Nias Utara'], ['lahewa', 'Kabupaten Nias Utara'], ['afulu', 'Kabupaten Nias Utara'], ['alasa', 'Kabupaten Nias Utara'], ['namohalu', 'Kabupaten Nias Utara'], ['tuhemberua', 'Kabupaten Nias Utara'], ['sitolu ori', 'Kabupaten Nias Utara'], ['tugala oyo', 'Kabupaten Nias Utara'],
  ['nias barat', 'Kabupaten Nias Barat'], ['nibar', 'Kabupaten Nias Barat'], ['lahomi', 'Kabupaten Nias Barat'], ['sirombu', 'Kabupaten Nias Barat'], ['mandrehe', 'Kabupaten Nias Barat'], ['moro o', 'Kabupaten Nias Barat'], ['moroo', 'Kabupaten Nias Barat'], ['lolofitu moi', 'Kabupaten Nias Barat'], ['ulu moroo', 'Kabupaten Nias Barat'],
  ['nias selatan', 'Kabupaten Nias Selatan'], ['nisel', 'Kabupaten Nias Selatan'], ['teluk dalam', 'Kabupaten Nias Selatan'], ['telukdalam', 'Kabupaten Nias Selatan'], ['lahusa', 'Kabupaten Nias Selatan'], ['gomo', 'Kabupaten Nias Selatan'], ['amandraya', 'Kabupaten Nias Selatan'], ['lolowa u', 'Kabupaten Nias Selatan'], ['lolowau', 'Kabupaten Nias Selatan'], ['hibala', 'Kabupaten Nias Selatan'], ['pulau-pulau batu', 'Kabupaten Nias Selatan'], ['mazino', 'Kabupaten Nias Selatan'], ['maniamolo', 'Kabupaten Nias Selatan'], ['fanayama', 'Kabupaten Nias Selatan'], ['susua', 'Kabupaten Nias Selatan'], ['umbunasi', 'Kabupaten Nias Selatan'], ['toma', 'Kabupaten Nias Selatan'],
  ['nias', 'Kabupaten Nias'], ['gido', 'Kabupaten Nias'], ['idano gawo', 'Kabupaten Nias'], ['idanogawo', 'Kabupaten Nias'], ['bawolato', 'Kabupaten Nias'], ['hiliduho', 'Kabupaten Nias'], ['hiliserangkai', 'Kabupaten Nias'], ['botomuzoi', 'Kabupaten Nias'], ['ulugawo', 'Kabupaten Nias'], ['ma u', 'Kabupaten Nias'], ['sogae adu', 'Kabupaten Nias'], ['somolo-molo', 'Kabupaten Nias'],
  // Fallback nama pendek yang berpotensi ambigu ditaruh paling akhir
  ['siantar', 'Kota Pematang Siantar']
];

// Pre-compile regex sekali saja, urut dari frasa terpanjang ke terpendek agar spesifik selalu menang
const COMPILED_KECAMATAN_HINTS = KECAMATAN_KOTA_HINTS
  .slice()
  .sort((a, b) => b[0].length - a[0].length)
  .map(entry => ({
    re: new RegExp('(^|[^a-z])' + entry[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)'),
    kab: entry[1]
  }));

function normalizeSekolahKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\bsma\s*negeri\b/g, 'sman')
    .replace(/\bsma\s*n\b/g, 'sman')
    .replace(/\bsmk\s*negeri\b/g, 'smkn')
    .replace(/\bsmk\s*n\b/g, 'smkn')
    .replace(/\bslb\s*negeri\b/g, 'slbn')
    .replace(/\bslb\s*n\b/g, 'slbn')
    .replace(/[^a-z0-9]/g, '');
}

let _sekolahMapMemo = null;
function buildSekolahKabMap() {
  if (_sekolahMapMemo) return _sekolahMapMemo;
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get('SIDILAGA_SEKOLAH_MAP_V1');
    if (cached) {
      _sekolahMapMemo = JSON.parse(cached);
      return _sekolahMapMemo;
    }
  } catch (e) {
    // Abaikan cache error
  }

  const map = {};
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEETS.SEKOLAH);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return map;
    const rows = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
    rows.forEach(r => {
      const kab = normalizeKabKotaName(r[0]);
      const sek = normalizeSekolahKey(r[1]);
      if (kab && sek) map[sek] = kab;
    });
    _sekolahMapMemo = map;
    try {
      const jsonStr = JSON.stringify(map);
      if (jsonStr.length < 95000) {
        CacheService.getScriptCache().put('SIDILAGA_SEKOLAH_MAP_V1', jsonStr, 300);
      }
    } catch (ce) {
      // CacheService limit 100KB; skip jika terlalu besar
    }
  } catch (e) {
    Logger.log('buildSekolahKabMap error: ' + e.message);
  }
  return map;
}

function inferKabKotaFromText(text) {
  const low = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!low) return '';
  for (let i = 0; i < COMPILED_KECAMATAN_HINTS.length; i++) {
    if (COMPILED_KECAMATAN_HINTS[i].re.test(low)) return COMPILED_KECAMATAN_HINTS[i].kab;
  }
  return '';
}

function isKnownCanonicalKabKota(kab) {
  const target = String(kab || '').trim().toLowerCase();
  return CONFIG.KAB_KOTA_LIST.some(k => k.toLowerCase() === target);
}

function isProvincialSatker(skName) {
  return skName === 'Dinas Pendidikan Provinsi Sumatera Utara' ||
         skName === 'UPTD TIKP Dinas Pendidikan Provinsi Sumatera Utara';
}

function resolveWilayah(rawKabKota, rawUnitKerja, sekolahMap, explicitSatker) {
  const expSk = String(explicitSatker || '').trim();
  if (isProvincialSatker(expSk)) {
    return { kabKota: '-', satuanKerja: expSk };
  }

  const unitLow = String(rawUnitKerja || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const kabLow = String(rawKabKota || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const combinedLow = (unitLow + ' ' + kabLow).trim();

  // 1. Cek jika pegawai internal UPTD TIK / TIKP
  if (
    /\buptd\s*tikp?\b/.test(combinedLow) ||
    /\btikp\b/.test(combinedLow) ||
    unitLow.indexOf('uptd tik') !== -1 ||
    kabLow.indexOf('uptd tik') !== -1
  ) {
    return {
      kabKota: '-',
      satuanKerja: 'UPTD TIKP Dinas Pendidikan Provinsi Sumatera Utara'
    };
  }

  // 2. Cek jika pegawai internal Dinas Pendidikan Provsu (bukan sekolah & bukan cabang dinas)
  const isCabdisMention = /cabang\s*dinas|\bcabdis\b/.test(combinedLow);
  const isSchoolMention = /\b(sman|smkn|slbn|sma|smk|slb)\b/.test(unitLow);
  if (
    !isCabdisMention && !isSchoolMention && (
      unitLow.indexOf('dinas pendidikan prov') !== -1 ||
      unitLow.indexOf('dinas pendiidkan prov') !== -1 ||
      unitLow.indexOf('disdik prov') !== -1 ||
      unitLow.indexOf('disdikprovsu') !== -1 ||
      unitLow === 'dinas pendidikan' ||
      unitLow === 'kantor dinas pendidikan' ||
      kabLow.indexOf('dinas pendidikan prov') !== -1 ||
      kabLow.indexOf('disdik prov') !== -1 ||
      kabLow.indexOf('disdikprovsu') !== -1 ||
      kabLow === 'provinsi sumatera utara'
    )
  ) {
    return {
      kabKota: '-',
      satuanKerja: 'Dinas Pendidikan Provinsi Sumatera Utara'
    };
  }

  // 3. Cek kecocokan sekolah di sheet SEKOLAH (paling akurat untuk sekolah)
  let kabFromSchool = '';
  if (sekolahMap && rawUnitKerja) {
    const skKey = normalizeSekolahKey(rawUnitKerja);
    if (skKey && sekolahMap[skKey]) {
      kabFromSchool = sekolahMap[skKey];
    }
  }

  // 4. Normalisasi Kab/Kota yang tertulis
  let normKab = normalizeKabKotaName(rawKabKota);
  if (!isKnownCanonicalKabKota(normKab)) {
    const inferredFromKab = inferKabKotaFromText(rawKabKota);
    if (inferredFromKab) normKab = inferredFromKab;
  }

  // 5. Prioritaskan kecocokan sheet SEKOLAH jika tersedia
  let finalKab = normKab;
  if (kabFromSchool) {
    finalKab = kabFromSchool;
  } else if (!isKnownCanonicalKabKota(finalKab)) {
    const inferredFromUnit = inferKabKotaFromText(rawUnitKerja);
    if (inferredFromUnit) finalKab = inferredFromUnit;
  }

  // 6. Petakan ke Cabang Dinas Wilayah I - XIV (jangan jatuhkan data tak dikenal ke Dinas Provsu)
  const sk = findSatuanKerjaByKabKota(finalKab);
  if (sk === 'Lainnya / Belum Terpetakan' && expSk && CONFIG.SATUAN_KERJA_MAP[expSk]) {
    return {
      kabKota: finalKab || String(rawKabKota || '').trim(),
      satuanKerja: expSk
    };
  }
  return {
    kabKota: finalKab || String(rawKabKota || '').trim(),
    satuanKerja: sk
  };
}

function findSatuanKerjaByKabKota(kabKota) {
  const normKab = normalizeKabKotaName(kabKota);
  const target = normKab.toLowerCase();
  for (const [sk, list] of Object.entries(CONFIG.SATUAN_KERJA_MAP)) {
    if (sk.startsWith('Cabang Dinas') && list.some(k => k.toLowerCase() === target)) {
      return sk;
    }
  }
  return 'Lainnya / Belum Terpetakan';
}

// ============================================================
// HELPER SLA (HARI KERJA SENIN-JUMAT)
// ============================================================
function hitungHariKerja(startDate, endDate) {
  if (!startDate || !endDate) return 0;
  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  if (end <= start) return 0;

  let count = 0;
  const cur = new Date(start);
  cur.setDate(cur.getDate() + 1);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++; // Abaikan Minggu (0) & Sabtu (6)
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function evaluasiSLA(timestampVal, status) {
  const st = String(status || '').trim();
  const activeStatuses = ['Menunggu Verifikasi', 'Diproses SIMGAJI', 'Pending', ''];
  if (!activeStatuses.includes(st)) {
    return { hariKerja: 0, slaLevel: 'selesai' };
  }
  const startDate = parseDateSafe(timestampVal);
  if (!startDate) return { hariKerja: 0, slaLevel: 'normal' };

  const hariKerja = hitungHariKerja(startDate, new Date());
  let slaLevel = 'normal';
  if (hariKerja > 5) slaLevel = 'kritis';
  else if (hariKerja > 3) slaLevel = 'peringatan';

  return { hariKerja: hariKerja, slaLevel: slaLevel };
}

// ============================================================
// HELPER AUTO-INCREMENT ID (ANTI-DUPLIKASI) & E-ARSIP DRIVE
// ============================================================
function getMaxExistingSequence(dataSheet) {
  const lastRow = dataSheet.getLastRow();
  let maxSeq = Math.max(0, lastRow - 1);
  if (lastRow <= 1) return maxSeq;
  try {
    const ids = dataSheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) {
      const m = String(ids[i][0] || '').trim().match(/-(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
  } catch (e) {
    Logger.log('getMaxExistingSequence error: ' + e.message);
  }
  return maxSeq;
}

function generateNextId(dataSheet, tglKode) {
  const props = PropertiesService.getScriptProperties();
  let lastSeq = parseInt(props.getProperty('SIDILAGA_LAST_SEQ') || '0', 10);
  if (isNaN(lastSeq)) lastSeq = 0;

  // Pastikan selalu lebih besar dari nomor urut terbesar yang sudah ada di kolom A
  const maxExisting = getMaxExistingSequence(dataSheet);
  if (lastSeq < maxExisting) {
    lastSeq = maxExisting;
  }

  const nextSeq = lastSeq + 1;
  props.setProperty('SIDILAGA_LAST_SEQ', String(nextSeq));
  return `ASN-${tglKode}-${String(nextSeq).padStart(4, '0')}`;
}

function getOrCreateFolder(parent, folderName) {
  const cleanName = String(folderName || 'Umum').replace(/[\\/:*?"<>|]/g, '-').trim();
  const iter = parent
    ? parent.getFoldersByName(cleanName)
    : DriveApp.getFoldersByName(cleanName);
  if (iter.hasNext()) return iter.next();
  // Privasi terjaga: tidak mengubah sharing menjadi ANYONE_WITH_LINK
  return parent ? parent.createFolder(cleanName) : DriveApp.createFolder(cleanName);
}

function getEArsipTargetFolder(dateObj, kategoriUtama) {
  const rootFolder = getOrCreateFolder(null, 'Arsip_Penggajian_Dokumen');
  const tahunFolder = getOrCreateFolder(rootFolder, String(dateObj.getFullYear()));
  const bulanNama = CONFIG.BULAN_ID[dateObj.getMonth()] || '00-Lainnya';
  const bulanFolder = getOrCreateFolder(tahunFolder, bulanNama);
  const katFolder = getOrCreateFolder(bulanFolder, kategoriUtama || 'Umum');
  return katFolder;
}

// ============================================================
// AUTENTIKASI & SESSION (5 KOLOM USERS)
// ============================================================
function sha256Hex(input) {
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input));
  return rawHash.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}

function hashPassword(password) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 'sha256$' + salt + '$' + sha256Hex(salt + ':' + String(password));
}

function verifyPasswordHash(plainPassword, storedPassword) {
  const p = String(plainPassword || '');
  const s = String(storedPassword || '').trim();
  if (!p || !s) return { valid: false, needsUpgrade: false };

  if (s.indexOf('sha256$') === 0) {
    const parts = s.split('$');
    if (parts.length === 3) {
      const expected = sha256Hex(parts[1] + ':' + p);
      return { valid: expected === parts[2], needsUpgrade: false };
    }
    return { valid: false, needsUpgrade: false };
  }

  // Kompatibilitas mundur: hash SHA-256 lama (tanpa salt) atau plaintext lama -> auto-upgrade saat login
  if (s === sha256Hex(p) || s === p) {
    return { valid: true, needsUpgrade: true };
  }
  return { valid: false, needsUpgrade: false };
}

function createSession(username, role, nama) {
  const token = Utilities.getUuid();
  const cache = CacheService.getScriptCache();
  cache.put('SESSION_' + token, JSON.stringify({ username, role, nama }), CONFIG.SESSION_DURATION);
  return token;
}

function verifySession(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('SESSION_' + token);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function destroySession(token) {
  if (token) CacheService.getScriptCache().remove('SESSION_' + token);
}

function login(username, password) {
  try {
    if (!username || !password) {
      return { status: 'error', message: 'Username dan password harus diisi.' };
    }
    const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'Belum ada user terdaftar.' };

    const rows = sheet.getRange(2, 1, lastRow - 1, 5).getDisplayValues();
    const uIn = String(username).trim().toLowerCase();
    const pIn = String(password).trim();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const u = String(row[0] || '').trim().toLowerCase();
      const storedPw = String(row[1] || '').trim();
      const nama = String(row[2] || '').trim();
      const role = String(row[3] || '').trim().toLowerCase();
      const status = String(row[4] || '').trim().toLowerCase();

      if (u === uIn) {
        const check = verifyPasswordHash(pIn, storedPw);
        if (!check.valid) break;
        if (!['aktif', 'active'].includes(status)) {
          return { status: 'error', message: 'Akun Anda sedang nonaktif.' };
        }
        // Migrasi otomatis password lama (plaintext / unsalted) ke salted SHA-256
        if (check.needsUpgrade) {
          try {
            sheet.getRange(i + 2, 2).setValue(hashPassword(pIn));
          } catch (migErr) {
            Logger.log('Password upgrade skipped: ' + migErr.message);
          }
        }
        const token = createSession(row[0].trim(), role, nama);
        return {
          status: 'success',
          token: token,
          username: row[0].trim(),
          role: role,
          nama: nama,
          message: 'Login berhasil!'
        };
      }
    }
    return { status: 'error', message: 'Username atau password salah.' };
  } catch (error) {
    return { status: 'error', message: 'Gagal login: ' + error.message };
  }
}

function logout(token) {
  destroySession(token);
  return { status: 'success', message: 'Berhasil logout.' };
}

function checkSession(token) {
  const session = verifySession(token);
  if (!session) return { status: 'invalid' };
  return { status: 'valid', username: session.username, role: session.role, nama: session.nama };
}

function changeOwnPassword(token, currentPassword, newPassword) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const curPw = String(currentPassword || '').trim();
  const nextPw = String(newPassword || '').trim();
  if (!curPw) return { status: 'error', message: 'Password saat ini wajib diisi.' };
  if (nextPw.length < 5) return { status: 'error', message: 'Password baru minimal 5 karakter.' };
  if (curPw === nextPw) return { status: 'error', message: 'Password baru harus berbeda dari password saat ini.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'User tidak ditemukan.' };

    const rows = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
    const targetU = String(session.username || '').trim().toLowerCase();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim().toLowerCase() === targetU) {
        const check = verifyPasswordHash(curPw, rows[i][1]);
        if (!check.valid) {
          return { status: 'error', message: 'Password saat ini salah.' };
        }
        sheet.getRange(i + 2, 2).setValue(hashPassword(nextPw));
        return { status: 'success', message: 'Password Anda berhasil diperbarui.' };
      }
    }
    return { status: 'error', message: 'User tidak ditemukan.' };
  } catch (e) {
    return { status: 'error', message: 'Gagal mengubah password: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// MANAJEMEN USER (ADMIN ONLY)
// ============================================================
function getAllUsers(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') {
    return { status: 'error', message: 'Akses ditolak. Hanya admin.' };
  }
  const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, 5).getDisplayValues();
  return rows.filter(r => String(r[0] || '').trim()).map(r => ({
    username: String(r[0] || '').trim(),
    nama: String(r[2] || '').trim(),
    role: String(r[3] || '').trim().toLowerCase(),
    status: String(r[4] || 'Aktif').trim() || 'Aktif',
    createdAt: '-'
  }));
}

function addUser(token, userData) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') {
    return { status: 'error', message: 'Akses ditolak. Hanya admin.' };
  }
  if (!userData) return { status: 'error', message: 'Data user tidak lengkap.' };

  const username = String(userData.username || '').trim();
  const password = String(userData.password || '').trim();
  const nama = String(userData.nama || '').trim();
  const role = String(userData.role || '').trim().toLowerCase();

  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
    return { status: 'error', message: 'Username harus 3–32 karakter (huruf, angka, titik, garis bawah, atau tanda hubung tanpa spasi).' };
  }
  if (password.length < 5) {
    return { status: 'error', message: 'Password minimal 5 karakter.' };
  }
  if (!nama) {
    return { status: 'error', message: 'Nama lengkap wajib diisi.' };
  }
  const allowedRoles = ['admin', 'staf', 'operator', 'verifikator', 'pimpinan'];
  if (!allowedRoles.includes(role)) {
    return { status: 'error', message: 'Role tidak valid.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const existing = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().map(r => String(r[0] || '').trim().toLowerCase());
      if (existing.includes(username.toLowerCase())) {
        return { status: 'error', message: 'Username sudah digunakan.' };
      }
    }
    sheet.appendRow([
      username,
      hashPassword(password),
      nama,
      role,
      'Aktif'
    ]);
    return { status: 'success', message: `User "${username}" berhasil ditambahkan.` };
  } catch (e) {
    return { status: 'error', message: 'Gagal menambahkan user: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteUser(token, username) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') return { status: 'error', message: 'Akses ditolak.' };

  const target = String(username || '').trim().toLowerCase();
  if (!target) return { status: 'error', message: 'Username tidak valid.' };
  if (target === String(session.username || '').trim().toLowerCase()) {
    return { status: 'error', message: 'Tidak dapat menghapus akun sendiri.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'User tidak ditemukan.' };
    const rows = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim().toLowerCase() === target) {
        sheet.deleteRow(i + 2);
        return { status: 'success', message: `User "${username}" berhasil dihapus.` };
      }
    }
    return { status: 'error', message: 'User tidak ditemukan.' };
  } catch (e) {
    return { status: 'error', message: 'Gagal menghapus user: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

function resetPassword(token, username, newPassword) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') return { status: 'error', message: 'Akses ditolak.' };

  const target = String(username || '').trim().toLowerCase();
  const cleanPw = String(newPassword || '').trim();
  if (!target) return { status: 'error', message: 'Username tidak valid.' };
  if (cleanPw.length < 5) return { status: 'error', message: 'Password minimal 5 karakter.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet(CONFIG.SHEETS.USERS);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'User tidak ditemukan.' };
    const rows = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim().toLowerCase() === target) {
        sheet.getRange(i + 2, 2).setValue(hashPassword(cleanPw));
        return { status: 'success', message: 'Password berhasil direset.' };
      }
    }
    return { status: 'error', message: 'User tidak ditemukan.' };
  } catch (e) {
    return { status: 'error', message: 'Gagal mereset password: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// MASTER SEKOLAH & FORM OPTIONS
// ============================================================
function getFormOptions() {
  let webAppUrl = '';
  try {
    webAppUrl = ScriptApp.getService().getUrl() || '';
  } catch (e) {
    webAppUrl = '';
  }
  return {
    kabKotaList: CONFIG.KAB_KOTA_LIST,
    satuanKerjaMap: CONFIG.SATUAN_KERJA_MAP,
    operatorList: CONFIG.OPERATOR_LIST,
    kategoriLayananMap: CONFIG.KATEGORI_LAYANAN_MAP,
    checklistSyaratMap: CONFIG.CHECKLIST_SYARAT_MAP,
    webAppUrl: webAppUrl
  };
}

function getSekolahByKabKota(token, kabKota) {
  const session = verifySession(token);
  if (!session) return [];
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEETS.SEKOLAH);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];
    const rows = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
    const target = normalizeKabKotaName(kabKota).toLowerCase();
    if (!target) return [];
    return rows
      .filter(r => normalizeKabKotaName(r[0]).toLowerCase() === target && String(r[1] || '').trim())
      .map(r => String(r[1]).trim());
  } catch (e) {
    Logger.log('getSekolahByKabKota error: ' + e.message);
    return [];
  }
}

function addSekolahToMasterIfMissing(kabKota, namaSekolah) {
  try {
    const kabClean = normalizeKabKotaName(kabKota);
    const sekClean = String(namaSekolah || '').replace(/\s+/g, ' ').trim();
    if (!kabClean || kabClean === '-' || !sekClean || sekClean === '-') return false;
    if (/^kantor\s+/i.test(sekClean)) return false;

    const sheet = getOrCreateSheet(CONFIG.SHEETS.SEKOLAH);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Kab_Kota', 'Nama_Sekolah']);
    }
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const rows = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
      const targetKab = kabClean.toLowerCase();
      const targetSek = sekClean.toLowerCase();
      const exists = rows.some(r =>
        normalizeKabKotaName(r[0]).toLowerCase() === targetKab &&
        String(r[1] || '').replace(/\s+/g, ' ').trim().toLowerCase() === targetSek
      );
      if (exists) return false;
    }
    sheet.appendRow([kabClean, sekClean]);
    return true;
  } catch (e) {
    Logger.log('addSekolahToMasterIfMissing error: ' + e.message);
    return false;
  }
}

function lookupNipInfo(token, nip) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const nipClean = String(nip || '').replace(/\D/g, '');
  if (nipClean.length !== 18) {
    return { status: 'success', found: false, latestProfile: null, recentRecords: [] };
  }

  try {
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) {
      return { status: 'success', found: false, latestProfile: null, recentRecords: [] };
    }

    const readCols = Math.max(16, Math.min(dataSheet.getLastColumn(), 22));
    const rows = dataSheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
    const sekolahMap = buildSekolahKabMap();
    const now = new Date();
    let latestProfile = null;
    const recentRecords = [];

    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (!String(r[0] || '').trim()) continue;
      const rowNip = String(r[2] || '').replace(/\D/g, '');
      if (rowNip !== nipClean) continue;

      const d = parseDateSafe(r[1]);
      const tglDisplay = d ? Utilities.formatDate(d, 'Asia/Jakarta', 'dd/MM/yyyy') : String(r[1] || '');
      const daysAgo = d ? Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))) : 9999;
      const wil = resolveWilayah(r[5], r[6], sekolahMap);
      const statusNorm = normalizeStatusValue(r[10]);

      if (!latestProfile) {
        latestProfile = {
          namaPemohon: String(r[3] || '').trim(),
          nip: nipClean,
          statusPegawai: String(r[16] || '').trim().toUpperCase(),
          jabatan: String(r[4] || '').trim(),
          satuanKerja: wil.satuanKerja,
          kabKota: wil.kabKota,
          unitKerja: String(r[6] || '').trim(),
          noHp: String(r[7] || '').trim()
        };
      }

      if (recentRecords.length < 8) {
        recentRecords.push({
          id: String(r[0] || '').trim(),
          timestamp: tglDisplay,
          daysAgo: daysAgo,
          kategoriUtama: String(r[8] || '').trim(),
          urusan: String(r[9] || '').trim(),
          status: statusNorm,
          noSkpp: String(r[12] || '').trim(),
          operator: String(r[14] || '').trim()
        });
      }
    }

    return {
      status: 'success',
      found: Boolean(latestProfile),
      latestProfile: latestProfile,
      recentRecords: recentRecords
    };
  } catch (error) {
    Logger.log('Error lookupNipInfo: ' + error.message);
    return { status: 'error', message: 'Gagal memeriksa riwayat NIP: ' + error.message };
  }
}

// ============================================================
// CRUD DATA LAYANAN (16 KOLOM SHEET DATA)
// ============================================================
function submitData(token, formData) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const allowedRoles = ['admin', 'staf', 'operator', 'verifikator'];
  if (!allowedRoles.includes(session.role)) {
    return { status: 'error', message: 'Akses ditolak. Role Anda tidak dapat menginput data.' };
  }
  if (!formData) {
    return { status: 'error', message: 'Data formulir tidak lengkap.' };
  }

  const namaPemohon = String(formData.namaPemohon || '').trim();
  const nipClean = String(formData.nip || '').replace(/\D/g, '');
  const hpClean = String(formData.noHp || '').replace(/[^\d+]/g, '');
  const kategoriUtama = String(formData.kategoriUtama || '').trim();
  const jenisLayanan = String(formData.jenisLayanan || formData.urusan || '').trim();

  if (!namaPemohon) return { status: 'error', message: 'Nama pemohon wajib diisi.' };
  if (nipClean.length !== 18) return { status: 'error', message: 'NIP harus terdiri dari 18 digit angka.' };
  if (hpClean && hpClean.replace(/\D/g, '').length < 9) return { status: 'error', message: 'No. HP tidak valid (minimal 9 digit angka).' };
  if (!kategoriUtama || !jenisLayanan) return { status: 'error', message: 'Kategori dan jenis layanan wajib dipilih.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const now = new Date();
    const tglKode = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyyMMdd');
    const timestampStr = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');

    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    ensureDataExtendedHeaders(dataSheet);
    const id = generateNextId(dataSheet, tglKode);

    // Upload Dokumen ke Google Drive terstruktur sesuai E-Arsip (Privat Internal)
    let documentUrl = '';
    let uploadWarning = '';
    if (formData.dokumenData && formData.dokumenName) {
      try {
        const rawDoc = String(formData.dokumenData);
        if (rawDoc.length > 14 * 1024 * 1024) {
          throw new Error('Ukuran file melebihi batas maksimal (10 MB).');
        }
        const targetFolder = getEArsipTargetFolder(now, kategoriUtama);
        const safeOriginalName = String(formData.dokumenName).replace(/[\\/:*?"<>|]/g, '_');
        const finalFileName = `${id}_${nipClean || 'NIP'}_${safeOriginalName}`;

        let blob;
        if (rawDoc.indexOf('base64,') !== -1) {
          const splitData = rawDoc.split('base64,');
          const mimeMatch = splitData[0].match(/:(.*?);/);
          const contentType = (mimeMatch && mimeMatch[1]) ? mimeMatch[1] : 'application/octet-stream';
          blob = Utilities.newBlob(Utilities.base64Decode(splitData[1]), contentType, finalFileName);
        } else {
          blob = Utilities.newBlob(Utilities.base64Decode(rawDoc), 'application/pdf', finalFileName);
        }
        documentUrl = targetFolder.createFile(blob).getUrl();
      } catch (err) {
        Logger.log('Upload E-Arsip error: ' + err.message);
        uploadWarning = 'Data tersimpan, namun dokumen gagal diunggah ke E-Arsip: ' + err.message;
      }
    }

    const nipText = "'" + nipClean;
    const hpText = hpClean ? "'" + hpClean : '';
    let ketFinal = stripDokumenUrl(formData.keterangan || '');
    if (documentUrl) ketFinal = ketFinal ? `${ketFinal} | Dokumen: ${documentUrl}` : `Dokumen: ${documentUrl}`;

    const op = (session.role === 'admin' && String(formData.operator || '').trim())
      ? String(formData.operator).trim()
      : (session.nama || session.username || 'Staf');

    const skInput = String(formData.satuanKerja || '').trim();
    const isProv = isProvincialSatker(skInput);
    const kabSave = isProv ? '-' : normalizeKabKotaName(formData.kabKota || '');
    let unitSave = String(formData.unitKerja || '').trim() || (isProv ? skInput : '-');
    if (isProv && resolveWilayah('-', unitSave, null).satuanKerja !== skInput) {
      unitSave = unitSave && unitSave !== '-' ? `${unitSave} - ${skInput}` : skInput;
    }

    const tglSkppParsed = parseDateSafe(formData.tglSkpp);
    const tglSkppSave = tglSkppParsed
      ? ("'" + Utilities.formatDate(tglSkppParsed, 'Asia/Jakarta', 'dd/MM/yyyy'))
      : (String(formData.tglSkpp || '').trim() ? ("'" + String(formData.tglSkpp).trim()) : '');

    // Field baru V.3: Status Pegawai (PNS/PPPK), Indikator Kelebihan Bayar (STS), Checklist SOP
    const statusPegRaw = String(formData.statusPegawai || '').trim().toUpperCase();
    const statusPegawai = (statusPegRaw === 'PNS' || statusPegRaw === 'PPPK') ? statusPegRaw : '';
    const adaKelebihan = String(formData.adaKelebihanBayar || '').trim().toLowerCase() === 'ya' ? 'Ya' : 'Tidak';
    const nominalKelebihan = adaKelebihan === 'Ya' ? normalizeNominalDigits(formData.nominalKelebihanBayar) : 0;
    const nomorSts = adaKelebihan === 'Ya' ? String(formData.nomorSts || '').trim() : '';
    const rawSetor = String(formData.statusSetorSts || '').trim();
    const statusSetorSts = adaKelebihan === 'Ya'
      ? (rawSetor === 'Sudah Setor' ? 'Sudah Setor' : 'Belum Setor')
      : '';
    const checklistArr = parseChecklistSafe(formData.checklistDokumen);
    const checklistJson = serializeChecklist(checklistArr);

    dataSheet.appendRow([
      id,
      "'" + timestampStr,
      nipText,
      namaPemohon,
      String(formData.jabatan || '').trim(),
      kabSave,
      unitSave,
      hpText,
      kategoriUtama,
      jenisLayanan,
      'Menunggu Verifikasi',
      tglSkppSave,
      String(formData.noSkpp || '').trim(),
      ketFinal,
      op,
      `${op} (${timestampStr})`,
      statusPegawai,
      adaKelebihan,
      nominalKelebihan || '',
      nomorSts,
      statusSetorSts,
      checklistJson
    ]);

    // Simpan sekolah manual ke master SEKOLAH jika diminta operator
    let sekolahAddedToMaster = false;
    if (formData.saveSekolahToMaster === true && !isProv && kabSave && kabSave !== '-' && unitSave && unitSave !== '-') {
      sekolahAddedToMaster = addSekolahToMasterIfMissing(kabSave, unitSave);
    }

    // Catat Audit Trail
    const logNotes = [];
    if (statusPegawai) logNotes.push(`Status: ${statusPegawai}`);
    if (checklistArr.length > 0) logNotes.push(`Checklist: ${checklistArr.length} syarat terpenuhi`);
    if (adaKelebihan === 'Ya') logNotes.push(`Kelebihan Bayar (${statusSetorSts}${nominalKelebihan ? ' Rp ' + nominalKelebihan : ''})`);
    if (sekolahAddedToMaster) logNotes.push(`Sekolah baru ditambahkan ke master: ${unitSave}`);
    appendAuditLogs([{
      timestamp: timestampStr,
      id: id,
      aksi: 'Input Berkas',
      statusLama: '-',
      statusBaru: 'Menunggu Verifikasi',
      petugas: op,
      catatan: logNotes.join(' · ') || 'Berkas diterima loket SIDILAGA'
    }]);

    return {
      status: 'success',
      message: uploadWarning ? `${uploadWarning} (ID: ${id})` : `Data berhasil disimpan dengan ID: ${id}`,
      uploadWarning: uploadWarning || '',
      sekolahAddedToMaster: sekolahAddedToMaster,
      id: id,
      receipt: {
        id: id,
        timestamp: timestampStr,
        nip: nipClean,
        namaPemohon: namaPemohon,
        statusPegawai: statusPegawai,
        jabatan: String(formData.jabatan || '').trim(),
        satuanKerja: skInput || findSatuanKerjaByKabKota(kabSave),
        kabKota: kabSave,
        unitKerja: unitSave,
        kategoriUtama: kategoriUtama,
        urusan: jenisLayanan,
        status: 'Menunggu Verifikasi',
        keterangan: stripDokumenUrl(formData.keterangan || ''),
        adaKelebihanBayar: adaKelebihan,
        nominalKelebihanBayar: nominalKelebihan,
        nomorSts: nomorSts,
        statusSetorSts: statusSetorSts,
        checklistDokumen: checklistArr,
        operator: op
      }
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal menyimpan data: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function getAllData(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  try {
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return [];

    const readCols = Math.max(16, Math.min(dataSheet.getLastColumn(), 22));
    const rows = dataSheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
    const sekolahMap = buildSekolahKabMap();
    return rows.filter(r => String(r[0] || '').trim()).map(r => {
      const rawKet = r[13] || '';
      const dokUrl = extractDokumenUrl(rawKet);
      const cleanKet = stripDokumenUrl(rawKet);
      const status = String(r[10] || '').trim() || 'Menunggu Verifikasi';
      const sla = evaluasiSLA(r[1], status);
      const wil = resolveWilayah(r[5], r[6], sekolahMap);
      const adaSts = String(r[17] || '').trim().toLowerCase() === 'ya' ? 'Ya' : 'Tidak';
      return {
        id: String(r[0] || '').trim(),
        timestamp: formatDateId(r[1], true),
        nip: r[2],
        namaPemohon: r[3],
        jabatan: r[4],
        kabKota: wil.kabKota,
        satuanKerja: wil.satuanKerja,
        unitKerja: r[6],
        noHp: r[7],
        kategoriUtama: r[8],
        jenisLayanan: r[9],
        urusan: r[9],
        status: status,
        hariKerja: sla.hariKerja,
        slaLevel: sla.slaLevel,
        tglSkpp: formatDateId(r[11], false),
        noSkpp: r[12] || '',
        keterangan: cleanKet,
        dokumenUrl: dokUrl,
        operator: r[14] || '',
        updateTerakhir: r[15] || '',
        statusPegawai: String(r[16] || '').trim().toUpperCase(),
        adaKelebihanBayar: adaSts,
        nominalKelebihanBayar: adaSts === 'Ya' ? normalizeNominalDigits(r[18]) : 0,
        nomorSts: adaSts === 'Ya' ? String(r[19] || '').trim() : '',
        statusSetorSts: adaSts === 'Ya' ? (String(r[20] || '').trim() || 'Belum Setor') : '',
        checklistDokumen: parseChecklistSafe(r[21])
      };
    });
  } catch (error) {
    Logger.log('Error getAllData: ' + error.message);
    return { status: 'error', message: 'Gagal memuat data: ' + error.message };
  }
}

function updateDataStatus(token, dataId, newStatus, keterangan, tglSkpp, noSkpp, extraMeta) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const allowedRoles = ['admin', 'staf', 'verifikator'];
  if (!allowedRoles.includes(session.role)) {
    return { status: 'error', message: 'Akses ditolak. Anda tidak memiliki izin mengubah status berkas.' };
  }

  const validStatuses = ['Menunggu Verifikasi', 'Diproses SIMGAJI', 'Revisi (TMS)', 'Selesai', 'Diterima', 'Ditolak', 'Pending'];
  if (!validStatuses.includes(newStatus)) return { status: 'error', message: 'Status tidak valid.' };

  const targetId = String(dataId || '').trim();
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    ensureDataExtendedHeaders(dataSheet);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'Data tidak ditemukan.' };

    const ids = dataSheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    const now = new Date();
    const nowStr = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
    const tsFull = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');

    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === targetId) {
        const rowNum = i + 2;
        const oldStatus = String(dataSheet.getRange(rowNum, 11).getDisplayValue() || 'Menunggu Verifikasi').trim();
        dataSheet.getRange(rowNum, 11).setValue(newStatus);
        if (tglSkpp !== undefined && tglSkpp !== null) {
          const parsedSkpp = parseDateSafe(tglSkpp);
          const fmtSkpp = parsedSkpp
            ? ("'" + Utilities.formatDate(parsedSkpp, 'Asia/Jakarta', 'dd/MM/yyyy'))
            : (String(tglSkpp).trim() ? ("'" + String(tglSkpp).trim()) : '');
          dataSheet.getRange(rowNum, 12).setValue(fmtSkpp);
        }
        if (noSkpp !== undefined && noSkpp !== null) {
          dataSheet.getRange(rowNum, 13).setValue(String(noSkpp).trim());
        }
        if (keterangan !== undefined && keterangan !== null) {
          // Pertahankan tautan dokumen E-Arsip lama agar tidak pernah terhapus saat catatan diubah
          const existingKet = dataSheet.getRange(rowNum, 14).getDisplayValue();
          dataSheet.getRange(rowNum, 14).setValue(mergeKeteranganWithDoc(keterangan, existingKet));
        }

        const logExtras = [];
        if (extraMeta && typeof extraMeta === 'object') {
          if (extraMeta.adaKelebihanBayar !== undefined) {
            const adaSts = String(extraMeta.adaKelebihanBayar || '').trim().toLowerCase() === 'ya' ? 'Ya' : 'Tidak';
            const nomSts = adaSts === 'Ya' ? normalizeNominalDigits(extraMeta.nominalKelebihanBayar) : 0;
            const noSts = adaSts === 'Ya' ? String(extraMeta.nomorSts || '').trim() : '';
            const stSetor = adaSts === 'Ya'
              ? (String(extraMeta.statusSetorSts || '').trim() === 'Sudah Setor' ? 'Sudah Setor' : 'Belum Setor')
              : '';
            dataSheet.getRange(rowNum, 18, 1, 4).setValues([[adaSts, nomSts || '', noSts, stSetor]]);
            if (adaSts === 'Ya') logExtras.push(`STS: ${stSetor}${noSts ? ' (' + noSts + ')' : ''}`);
          }
          if (extraMeta.checklistDokumen !== undefined) {
            dataSheet.getRange(rowNum, 22).setValue(serializeChecklist(extraMeta.checklistDokumen));
          }
        }

        dataSheet.getRange(rowNum, 16).setValue(`${session.nama} (${nowStr})`);

        const cleanKetLog = stripDokumenUrl(keterangan || '');
        if (noSkpp) logExtras.push(`SKPP: ${String(noSkpp).trim()}`);
        if (cleanKetLog) logExtras.push(cleanKetLog);
        appendAuditLogs([{
          timestamp: tsFull,
          id: targetId,
          aksi: 'Update Status',
          statusLama: oldStatus,
          statusBaru: newStatus,
          petugas: session.nama || session.username,
          catatan: logExtras.join(' · ')
        }]);

        return { status: 'success', message: `Status berkas ${targetId} diperbarui menjadi "${newStatus}".` };
      }
    }
    return { status: 'error', message: 'ID Berkas tidak ditemukan.' };
  } catch (error) {
    return { status: 'error', message: 'Gagal memperbarui status: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function editData(token, dataId, updatedData) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const allowedRoles = ['admin', 'staf', 'verifikator'];
  if (!allowedRoles.includes(session.role)) {
    return { status: 'error', message: 'Akses ditolak. Pimpinan tidak dapat mengubah data.' };
  }

  if (!dataId || !updatedData) {
    return { status: 'error', message: 'Parameter edit tidak lengkap.' };
  }

  const namaClean = String(updatedData.namaPemohon || '').trim();
  const nipClean = String(updatedData.nip || '').replace(/\D/g, '');
  if (!namaClean) return { status: 'error', message: 'Nama pemohon wajib diisi.' };
  if (nipClean.length !== 18) return { status: 'error', message: 'NIP harus terdiri dari 18 digit angka.' };

  const validStatuses = ['Menunggu Verifikasi', 'Diproses SIMGAJI', 'Revisi (TMS)', 'Selesai', 'Diterima', 'Ditolak', 'Pending'];
  const statusClean = String(updatedData.status || 'Menunggu Verifikasi').trim();
  if (!validStatuses.includes(statusClean)) {
    return { status: 'error', message: 'Status layanan tidak valid.' };
  }

  const targetId = String(dataId).trim();
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    ensureDataExtendedHeaders(dataSheet);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'Data tidak ditemukan.' };

    const ids = dataSheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    const now = new Date();
    const nowStr = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
    const tsFull = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');
    const sekolahMap = buildSekolahKabMap();

    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === targetId) {
        const rowNum = i + 2;
        const oldStatus = String(dataSheet.getRange(rowNum, 11).getDisplayValue() || 'Menunggu Verifikasi').trim();
        const hpClean = String(updatedData.noHp || '').replace(/[^\d+]/g, '').trim();
        const skInput = String(updatedData.satuanKerja || '').trim();
        let unitSave = String(updatedData.unitKerja || '').trim();

        const wil = resolveWilayah(updatedData.kabKota, unitSave, sekolahMap, skInput);
        if (isProvincialSatker(wil.satuanKerja) && resolveWilayah('-', unitSave, sekolahMap).satuanKerja !== wil.satuanKerja) {
          unitSave = unitSave && unitSave !== '-' ? `${unitSave} - ${wil.satuanKerja}` : wil.satuanKerja;
        }

        const tglSkppParsed = parseDateSafe(updatedData.tglSkpp);
        const tglSkppStr = tglSkppParsed
          ? Utilities.formatDate(tglSkppParsed, 'Asia/Jakarta', 'dd/MM/yyyy')
          : String(updatedData.tglSkpp || '').trim();

        const existingKet = dataSheet.getRange(rowNum, 14).getDisplayValue();
        const ketMerged = mergeKeteranganWithDoc(updatedData.keterangan || '', existingKet);

        // Update kolom C..N dan P (pertahankan ID di A, Timestamp di B, Operator_Input di O)
        dataSheet.getRange(rowNum, 3, 1, 12).setValues([[
          "'" + nipClean,
          namaClean,
          String(updatedData.jabatan || '').trim(),
          wil.kabKota,
          unitSave,
          hpClean ? ("'" + hpClean) : '',
          String(updatedData.kategoriUtama || '').trim(),
          String(updatedData.jenisLayanan || '').trim(),
          statusClean,
          tglSkppStr ? ("'" + tglSkppStr) : '',
          String(updatedData.noSkpp || '').trim(),
          ketMerged
        ]]);
        dataSheet.getRange(rowNum, 16).setValue(`${session.nama} (${nowStr}) [Edit]`);

        // Update kolom Q..U (Status Pegawai & STS)
        const statusPegRaw = String(updatedData.statusPegawai || '').trim().toUpperCase();
        const statusPegawai = (statusPegRaw === 'PNS' || statusPegRaw === 'PPPK') ? statusPegRaw : '';
        const adaSts = String(updatedData.adaKelebihanBayar || '').trim().toLowerCase() === 'ya' ? 'Ya' : 'Tidak';
        const nomSts = adaSts === 'Ya' ? normalizeNominalDigits(updatedData.nominalKelebihanBayar) : 0;
        const noSts = adaSts === 'Ya' ? String(updatedData.nomorSts || '').trim() : '';
        const stSetor = adaSts === 'Ya'
          ? (String(updatedData.statusSetorSts || '').trim() === 'Sudah Setor' ? 'Sudah Setor' : 'Belum Setor')
          : '';
        dataSheet.getRange(rowNum, 17, 1, 5).setValues([[
          statusPegawai,
          adaSts,
          nomSts || '',
          noSts,
          stSetor
        ]]);

        appendAuditLogs([{
          timestamp: tsFull,
          id: targetId,
          aksi: 'Edit Data',
          statusLama: oldStatus,
          statusBaru: statusClean,
          petugas: session.nama || session.username,
          catatan: stripDokumenUrl(updatedData.keterangan || '') || 'Perubahan data berkas'
        }]);

        return { status: 'success', message: `Data berkas ${targetId} berhasil diperbarui.` };
      }
    }
    return { status: 'error', message: 'ID Berkas tidak ditemukan.' };
  } catch (error) {
    return { status: 'error', message: 'Gagal menyimpan perubahan data: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function batchUpdateStatus(token, idList, newStatus) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const allowedRoles = ['admin', 'staf', 'verifikator'];
  if (!allowedRoles.includes(session.role)) return { status: 'error', message: 'Akses ditolak.' };

  if (!Array.isArray(idList) || idList.length === 0) {
    return { status: 'error', message: 'Tidak ada berkas yang dipilih.' };
  }

  const validStatuses = ['Menunggu Verifikasi', 'Diproses SIMGAJI', 'Revisi (TMS)', 'Selesai'];
  if (!validStatuses.includes(newStatus)) return { status: 'error', message: 'Status tidak valid.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'Data tidak ditemukan.' };

    const targetSet = new Set(idList.map(x => String(x).trim()));
    const rowCount = lastRow - 1;
    const ids = dataSheet.getRange(2, 1, rowCount, 1).getDisplayValues();
    const statusRange = dataSheet.getRange(2, 11, rowCount, 1);
    const auditRange = dataSheet.getRange(2, 16, rowCount, 1);
    const statusVals = statusRange.getValues();
    const auditVals = auditRange.getValues();

    const now = new Date();
    const nowStr = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
    const tsFull = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');
    const auditVal = `${session.nama} (${nowStr})`;

    let updatedCount = 0;
    const logEntries = [];
    for (let i = 0; i < ids.length; i++) {
      const rowId = String(ids[i][0] || '').trim();
      if (targetSet.has(rowId)) {
        const prevSt = String(statusVals[i][0] || 'Menunggu Verifikasi').trim();
        statusVals[i][0] = newStatus;
        auditVals[i][0] = auditVal;
        updatedCount++;
        logEntries.push({
          timestamp: tsFull,
          id: rowId,
          aksi: 'Update Massal',
          statusLama: prevSt,
          statusBaru: newStatus,
          petugas: session.nama || session.username,
          catatan: 'Diperbarui secara massal'
        });
      }
    }

    if (updatedCount === 0) {
      return { status: 'error', message: 'Tidak ada ID berkas yang cocok.' };
    }
    statusRange.setValues(statusVals);
    auditRange.setValues(auditVals);
    appendAuditLogs(logEntries);

    return {
      status: 'success',
      updatedCount: updatedCount,
      message: `${updatedCount} berkas berhasil diperbarui menjadi "${newStatus}".`
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal memperbarui massal: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteData(token, id) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') return { status: 'error', message: 'Hanya admin yang dapat menghapus data.' };

  const targetId = String(id || '').trim();
  if (!targetId) return { status: 'error', message: 'ID data tidak valid.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'error', message: 'Data tidak ditemukan.' };

    const ids = dataSheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === targetId) {
        const rowNum = i + 2;
        const prevSt = String(dataSheet.getRange(rowNum, 11).getDisplayValue() || '-').trim();
        const prevNama = String(dataSheet.getRange(rowNum, 4).getDisplayValue() || '').trim();
        dataSheet.deleteRow(rowNum);
        appendAuditLogs([{
          timestamp: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss'),
          id: targetId,
          aksi: 'Hapus Berkas',
          statusLama: prevSt,
          statusBaru: 'Dihapus',
          petugas: session.nama || session.username,
          catatan: prevNama ? `Pemohon: ${prevNama}` : 'Data dihapus admin'
        }]);
        return { status: 'success', message: `Data ${targetId} berhasil dihapus.` };
      }
    }
    return { status: 'error', message: 'Data tidak ditemukan.' };
  } catch (error) {
    return { status: 'error', message: 'Gagal menghapus data: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function getAuditLogById(token, dataId) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  const targetId = String(dataId || '').trim();
  if (!targetId) return { status: 'error', message: 'ID berkas tidak valid.' };

  try {
    const logSheet = ensureLogSheet();
    const lastRow = logSheet.getLastRow();
    const logs = [];
    if (lastRow > 1) {
      const rows = logSheet.getRange(2, 1, lastRow - 1, 7).getDisplayValues();
      rows.forEach(r => {
        if (String(r[1] || '').trim() === targetId) {
          logs.push({
            timestamp: r[0] || '',
            id: r[1] || '',
            aksi: r[2] || '',
            statusLama: r[3] || '-',
            statusBaru: r[4] || '-',
            petugas: r[5] || '',
            catatan: r[6] || ''
          });
        }
      });
    }

    // Hitung durasi penyelesaian (hari kerja) dari log input / data awal hingga selesai pertama
    let durasiHariKerja = null;
    let isSelesai = false;
    if (logs.length > 0) {
      const startD = parseDateSafe(logs[0].timestamp);
      const doneEntry = logs.find(l => normalizeStatusValue(l.statusBaru) === 'Selesai');
      if (startD && doneEntry) {
        const endD = parseDateSafe(doneEntry.timestamp);
        if (endD) {
          durasiHariKerja = hitungHariKerja(startD, endD);
          isSelesai = true;
        }
      } else if (startD) {
        durasiHariKerja = hitungHariKerja(startD, new Date());
      }
    }

    return {
      status: 'success',
      logs: logs,
      durasiHariKerja: durasiHariKerja,
      isSelesai: isSelesai
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal memuat riwayat aktivitas: ' + error.message };
  }
}

// ============================================================
// IMPORT EXCEL SKPP MASSAL (ADMIN ONLY)
// Struktur Excel: NO | NAMA | NIP | JABATAN | KAB/KOTA | ASAL SEKOLAH | KEPENTINGAN | TGL SKPP | NO SKPP | KETERANGAN
// ============================================================
function autoMapKepentingan(rawText, defaultKategori) {
  const defKat = String(defaultKategori || 'Penghentian Gaji & SKPP').trim();
  const raw = String(rawText || '').trim();
  if (!raw) {
    return { kategori: defKat, jenis: 'Pensiun (BUP / APS / Uzur)', mapped: true };
  }
  const low = raw.toLowerCase().replace(/\s+/g, ' ');

  // 1. Penghentian Gaji & SKPP
  if (/(meninggal|wafat|udw|terusan|tewas|almarhum|\balm\b)/.test(low)) {
    return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Meninggal Dunia (Gaji Terusan & UDW)', mapped: true };
  }
  if (/(pensiun|\bbup\b|\baps\b|uzur|purna|janda|duda)/.test(low)) {
    return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Pensiun (BUP / APS / Uzur)', mapped: true };
  }
  if (/(cltn|cuti di luar|cuti luar)/.test(low)) {
    return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Cuti di Luar Tanggungan Negara (CLTN)', mapped: true };
  }
  if (/(mutasi masuk|pengaktifan|aktif kembali)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Mutasi Masuk / Pengaktifan Kembali', mapped: true };
  }
  if (/(mutasi|pindah|alih tugas|keluar instansi)/.test(low)) {
    return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Mutasi Keluar Instansi', mapped: true };
  }
  if (/(berhenti|pemberhentian|\btdh\b|\bdh\b|\bptdh\b|pecat|mengundurkan|hukdis|hukuman disiplin)/.test(low)) {
    return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Pemberhentian (DH / TDH / Sementara)', mapped: true };
  }

  // 2. Perubahan Data Gaji
  if (/(\bkgb\b|gaji berkala|berkala)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Kenaikan Gaji Berkala (KGB)', mapped: true };
  }
  if (/(kenaikan pangkat|naik pangkat|\bkp\b)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Kenaikan Pangkat (KP)', mapped: true };
  }
  if (/(cpns|pppk|perubahan status)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Perubahan Status (CPNS ke PNS / PPPK)', mapped: true };
  }
  if (/(\bkp4\b|tunjangan keluarga|keluarga|nikah|cerai|\banak\b|suami|istri)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Tunjangan Keluarga (KP4)', mapped: true };
  }
  if (/(tunjangan jabatan|fungsional|struktural)/.test(low)) {
    return { kategori: 'Perubahan Data Gaji', jenis: 'Perubahan Tunjangan Jabatan', mapped: true };
  }

  // 3. Kekurangan & Gaji Susulan
  if (/(kekurangan|rapel)/.test(low)) {
    return { kategori: 'Kekurangan & Gaji Susulan', jenis: 'Kekurangan Gaji (Rapel)', mapped: true };
  }
  if (/(susulan)/.test(low)) {
    return { kategori: 'Kekurangan & Gaji Susulan', jenis: 'Gaji Susulan', mapped: true };
  }

  // 4. Administrasi Gaji
  if (/(1721|pajak|bukti potong|\ba2\b)/.test(low)) {
    return { kategori: 'Administrasi Gaji', jenis: 'Bukti Potong Pajak (1721-A2)', mapped: true };
  }
  if (/(rekening|\bbank\b)/.test(low)) {
    return { kategori: 'Administrasi Gaji', jenis: 'Perubahan Nomor Rekening Gaji', mapped: true };
  }
  if (/(potongan|koperasi|bpjs|iuran)/.test(low)) {
    return { kategori: 'Administrasi Gaji', jenis: 'Penyesuaian Potongan Gaji', mapped: true };
  }
  if (/(slip|penghasilan|surat keterangan)/.test(low)) {
    return { kategori: 'Administrasi Gaji', jenis: 'Surat Keterangan Penghasilan / Slip Gaji', mapped: true };
  }

  // Fallback: simpan teks asli apa adanya
  return { kategori: defKat, jenis: raw, mapped: false };
}

function getExistingSkppKeys(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') {
    return { status: 'error', message: 'Akses ditolak. Hanya admin.' };
  }
  try {
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'success', keys: [] };

    const rows = dataSheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues();
    const keys = [];
    rows.forEach(r => {
      const nip = String(r[2] || '').replace(/\D/g, '');
      const noSkpp = String(r[12] || '').trim().toLowerCase();
      if (nip && noSkpp) {
        keys.push(`${nip}|${noSkpp}`);
      }
    });
    return { status: 'success', keys: keys };
  } catch (error) {
    return { status: 'error', message: 'Gagal memeriksa data duplikat: ' + error.message };
  }
}

function importSkppBatch(token, rowsData, options) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') {
    return { status: 'error', message: 'Akses ditolak. Hanya admin yang dapat mengimpor data.' };
  }
  if (!Array.isArray(rowsData) || rowsData.length === 0) {
    return { status: 'error', message: 'Tidak ada baris data valid untuk diimpor.' };
  }

  const opt = options || {};
  const validDefaultStatuses = ['Selesai', 'Menunggu Verifikasi', 'Diproses SIMGAJI', 'Revisi (TMS)'];
  const defaultStatus = String(opt.defaultStatus || 'Selesai').trim();
  if (!validDefaultStatuses.includes(defaultStatus)) {
    return { status: 'error', message: 'Status default import tidak valid.' };
  }
  const defaultKategori = String(opt.defaultKategori || 'Penghentian Gaji & SKPP').trim();

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    ensureDataExtendedHeaders(dataSheet);
    const lastRow = dataSheet.getLastRow();

    // Kumpulkan kunci duplikat (NIP + No_SKPP) yang sudah ada di sheet DATA
    const existingKeys = new Set();
    if (lastRow > 1) {
      const existingRows = dataSheet.getRange(2, 1, lastRow - 1, 13).getDisplayValues();
      existingRows.forEach(r => {
        const nip = String(r[2] || '').replace(/\D/g, '');
        const noSkpp = String(r[12] || '').trim().toLowerCase();
        if (nip && noSkpp) existingKeys.add(`${nip}|${noSkpp}`);
      });
    }

    const now = new Date();
    const nowStr = Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
    const opLabel = `Import Excel - ${session.nama}`;
    const auditLabel = `${opLabel} (${nowStr})`;

    const props = PropertiesService.getScriptProperties();
    let lastSeq = parseInt(props.getProperty('SIDILAGA_LAST_SEQ') || '0', 10);
    if (isNaN(lastSeq)) lastSeq = 0;
    const maxExisting = getMaxExistingSequence(dataSheet);
    if (lastSeq < maxExisting) lastSeq = maxExisting;

    const sekolahMap = buildSekolahKabMap();
    const toInsert = [];
    let skippedDuplicate = 0;
    let skippedInvalid = 0;

    rowsData.forEach(item => {
      const nama = String(item.nama || '').trim();
      const nipClean = String(item.nip || '').replace(/\D/g, '');
      const noSkpp = String(item.noSkpp || '').trim();

      if (!nama || !nipClean) {
        skippedInvalid++;
        return;
      }

      const dupKey = noSkpp ? `${nipClean}|${noSkpp.toLowerCase()}` : '';
      if (dupKey && existingKeys.has(dupKey)) {
        skippedDuplicate++;
        return;
      }
      if (dupKey) existingKeys.add(dupKey);

      // Tentukan tanggal timestamp dari Tgl_SKPP jika valid, jika tidak pakai hari ini
      const parsedTgl = parseDateSafe(item.tglSkpp);
      const refDate = parsedTgl || now;
      const tglKode = Utilities.formatDate(refDate, 'Asia/Jakarta', 'yyyyMMdd');
      const timestampStr = Utilities.formatDate(refDate, 'Asia/Jakarta', 'dd/MM/yyyy');
      const tglSkppFormatted = parsedTgl
        ? Utilities.formatDate(parsedTgl, 'Asia/Jakarta', 'dd/MM/yyyy')
        : String(item.tglSkpp || '').trim();

      lastSeq++;
      const id = `ASN-${tglKode}-${String(lastSeq).padStart(4, '0')}`;

      const mappedLayanan = autoMapKepentingan(item.kepentingan, defaultKategori);
      const wil = resolveWilayah(item.kabKota, item.asalSekolah, sekolahMap);
      const kabClean = wil.kabKota;

      toInsert.push([
        id,                                               // A: ID_Registrasi
        "'" + timestampStr,                               // B: Timestamp (Plain Text)
        "'" + nipClean,                                   // C: NIP (Plain Text)
        nama,                                             // D: Nama_Pegawai
        String(item.jabatan || '-').trim() || '-',        // E: Jabatan
        kabClean,                                         // F: Kab_Kota (ternormalisasi)
        String(item.asalSekolah || '').trim() || '-',     // G: Asal_Sekolah_Unit
        '',                                               // H: No_HP
        mappedLayanan.kategori,                           // I: Kategori_Utama (auto-mapped)
        mappedLayanan.jenis,                              // J: Jenis_Layanan (auto-mapped)
        defaultStatus,                                    // K: Status
        tglSkppFormatted ? ("'" + tglSkppFormatted) : '', // L: Tgl_SKPP (Plain Text anti-serial)
        noSkpp,                                           // M: No_SKPP
        String(item.keterangan || '').trim(),             // N: Keterangan
        opLabel,                                          // O: Operator_Input
        auditLabel,                                       // P: Update_Terakhir
        String(item.statusPegawai || '').trim().toUpperCase(), // Q: Status_Pegawai
        'Tidak',                                          // R: Ada_Kelebihan_Bayar
        '',                                               // S: Nominal_Kelebihan_Bayar
        '',                                               // T: Nomor_STS
        '',                                               // U: Status_Setor_STS
        ''                                                // V: Checklist_Dokumen
      ]);
    });

    if (toInsert.length > 0) {
      dataSheet.getRange(lastRow + 1, 1, toInsert.length, 22).setValues(toInsert);
      props.setProperty('SIDILAGA_LAST_SEQ', String(lastSeq));
    }

    return {
      status: 'success',
      inserted: toInsert.length,
      skippedDuplicate: skippedDuplicate,
      skippedInvalid: skippedInvalid,
      message: `Import selesai: ${toInsert.length} data berhasil masuk, ${skippedDuplicate} duplikat dilewati, ${skippedInvalid} tidak valid.`
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal mengimpor data: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

function repairExistingData(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (session.role !== 'admin') {
    return { status: 'error', message: 'Akses ditolak. Hanya admin yang dapat menjalankan perbaikan data.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'success', fixedRows: 0, fixedKab: 0, fixedDate: 0, fixedLayanan: 0, message: 'Tidak ada data untuk diperbaiki.' };

    const sekolahMap = buildSekolahKabMap();
    const range = dataSheet.getRange(2, 1, lastRow - 1, 16);
    const rawValues = range.getValues();
    const dispValues = range.getDisplayValues();

    let fixedKab = 0;
    let fixedDate = 0;
    let fixedLayanan = 0;
    let changedAnyRow = 0;

    const updatedRows = rawValues.map((row, idx) => {
      const disp = dispValues[idx];
      if (!disp[0]) return row;

      let rowChanged = false;
      let dateFixedInRow = false;
      const newRow = row.slice();

      // 1. Rapikan Kab_Kota (Kolom F / index 5) menggunakan sheet SEKOLAH + normalisasi 33 Kab/Kota
      const oldKab = String(disp[5] || '').trim();
      const unitStr = String(disp[6] || '').trim();
      const wil = resolveWilayah(oldKab, unitStr, sekolahMap);
      if (wil.kabKota && wil.kabKota !== oldKab) {
        newRow[5] = wil.kabKota;
        fixedKab++;
        rowChanged = true;
      }

      // 2. Rapikan Tgl_SKPP (Kolom L / index 11) jika berupa angka serial atau format tak seragam
      const rawSkpp = row[11];
      const dispSkpp = String(disp[11] || '').trim();
      if (dispSkpp) {
        const parsedSkpp = parseDateSafe(rawSkpp !== '' ? rawSkpp : dispSkpp);
        if (parsedSkpp) {
          const fmtSkpp = Utilities.formatDate(parsedSkpp, 'Asia/Jakarta', 'dd/MM/yyyy');
          if (dispSkpp !== fmtSkpp) {
            newRow[11] = "'" + fmtSkpp;
            dateFixedInRow = true;
            rowChanged = true;
          }
          // Jika data berasal dari Import Excel, sinkronkan Timestamp (Kolom B) dengan Tgl_SKPP
          if (String(disp[14] || '').indexOf('Import Excel') === 0) {
            const dispTs = String(disp[1] || '').trim().slice(0, 10);
            if (dispTs !== fmtSkpp) {
              newRow[1] = "'" + fmtSkpp;
              dateFixedInRow = true;
              rowChanged = true;
            }
          }
        }
      }
      if (dateFixedInRow) fixedDate++;

      // 3. Rapikan Jenis_Layanan & Kategori_Utama (Kolom I & J / index 8 & 9) untuk singkatan seperti HUKDIS
      const oldKat = String(disp[8] || '').trim();
      const oldJenis = String(disp[9] || '').trim();
      if (oldJenis) {
        const mapped = autoMapKepentingan(oldJenis, oldKat || 'Penghentian Gaji & SKPP');
        if (mapped.mapped && (mapped.jenis !== oldJenis || mapped.kategori !== oldKat)) {
          newRow[8] = mapped.kategori;
          newRow[9] = mapped.jenis;
          fixedLayanan++;
          rowChanged = true;
        }
      }

      // Pertahankan NIP & No_HP sebagai teks
      if (disp[2]) newRow[2] = "'" + String(disp[2]).replace(/\D/g, '');
      if (disp[7]) newRow[7] = "'" + String(disp[7]).trim();

      if (rowChanged) changedAnyRow++;
      return newRow;
    });

    if (changedAnyRow > 0) {
      range.setValues(updatedRows);
    }

    return {
      status: 'success',
      fixedRows: changedAnyRow,
      fixedKab: fixedKab,
      fixedDate: fixedDate,
      fixedLayanan: fixedLayanan,
      message: `Perbaikan selesai (${changedAnyRow} baris diperbarui): ${fixedKab} Kab/Kota, ${fixedDate} Tanggal SKPP, ${fixedLayanan} Jenis Layanan dirapikan.`
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal memperbaiki data: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// DASHBOARD & REKAP BULANAN (DENGAN RINGKASAN SLA)
// ============================================================
function getDashboardStats(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (!['admin', 'pimpinan'].includes(session.role)) {
    return { status: 'error', message: 'Akses ditolak. Hanya Admin dan Pimpinan.' };
  }

  const stats = {
    totalKeseluruhan: 0,
    byKategori: {
      'Penghentian Gaji & SKPP': 0,
      'Perubahan Data Gaji': 0,
      'Kekurangan & Gaji Susulan': 0,
      'Administrasi Gaji': 0,
      'Lainnya': 0
    },
    byJenisLayanan: {},
    byStatus: {
      'Menunggu Verifikasi': 0,
      'Diproses SIMGAJI': 0,
      'Revisi (TMS)': 0,
      'Selesai': 0
    },
    slaSummary: {
      peringatan: 0, // > 3 hari kerja
      kritis: 0      // > 5 hari kerja
    },
    byStatusPegawai: {
      PNS: 0,
      PPPK: 0,
      lainnya: 0
    },
    stsSummary: {
      totalKasus: 0,
      belumSetor: 0,
      sudahSetor: 0,
      totalNominalBelumSetor: 0
    },
    perKabKota: {},
    perSatuanKerja: {},
    perWilayahGrouped: {},
    perBulan: {}
  };

  try {
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return stats;

    const sekolahMap = buildSekolahKabMap();
    const readCols = Math.max(16, Math.min(dataSheet.getLastColumn(), 22));
    const rows = dataSheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
    rows.forEach(r => {
      if (!String(r[0] || '').trim()) return;
      stats.totalKeseluruhan++;

      const kat = String(r[8] || '').trim();
      const jenis = String(r[9] || '').trim();
      const rawSt = String(r[10] || '').trim();
      const normSt = normalizeStatusValue(rawSt);
      const wil = resolveWilayah(r[5], r[6], sekolahMap);
      const kab = wil.kabKota;
      const sk = wil.satuanKerja;

      if (stats.byKategori[kat] !== undefined) stats.byKategori[kat]++;
      else stats.byKategori['Lainnya']++;

      if (jenis) stats.byJenisLayanan[jenis] = (stats.byJenisLayanan[jenis] || 0) + 1;
      if (stats.byStatus[normSt] !== undefined) stats.byStatus[normSt]++;

      const stPeg = String(r[16] || '').trim().toUpperCase();
      if (stPeg === 'PNS') stats.byStatusPegawai.PNS++;
      else if (stPeg === 'PPPK') stats.byStatusPegawai.PPPK++;
      else stats.byStatusPegawai.lainnya++;

      if (String(r[17] || '').trim().toLowerCase() === 'ya') {
        stats.stsSummary.totalKasus++;
        const stSetor = String(r[20] || '').trim();
        if (stSetor === 'Sudah Setor') {
          stats.stsSummary.sudahSetor++;
        } else {
          stats.stsSummary.belumSetor++;
          stats.stsSummary.totalNominalBelumSetor += normalizeNominalDigits(r[18]);
        }
      }

      const sla = evaluasiSLA(r[1], rawSt);
      if (sla.slaLevel === 'kritis') stats.slaSummary.kritis++;
      else if (sla.slaLevel === 'peringatan') stats.slaSummary.peringatan++;

      if (kab || sk) {
        stats.perSatuanKerja[sk] = (stats.perSatuanKerja[sk] || 0) + 1;
        if (!stats.perWilayahGrouped[sk]) {
          stats.perWilayahGrouped[sk] = { total: 0, kabKota: {} };
        }
        stats.perWilayahGrouped[sk].total++;

        // Khusus Dinas Pendidikan Provsu & UPTD TIKP tidak memiliki sub-baris Kab/Kota
        if (!isProvincialSatker(sk)) {
          const kabLabel = (kab && kab !== '-') ? kab : 'Belum Ditentukan';
          stats.perKabKota[kabLabel] = (stats.perKabKota[kabLabel] || 0) + 1;
          stats.perWilayahGrouped[sk].kabKota[kabLabel] = (stats.perWilayahGrouped[sk].kabKota[kabLabel] || 0) + 1;
        }
      }

      const d = parseDateSafe(r[1]);
      if (d) {
        const monthKey = Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM');
        stats.perBulan[monthKey] = (stats.perBulan[monthKey] || 0) + 1;
      }
    });
    return stats;
  } catch (error) {
    Logger.log('Error getDashboardStats: ' + error.message);
    return { status: 'error', message: 'Gagal memuat statistik dashboard: ' + error.message };
  }
}

function getMonthlyRecapData(token) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();

  try {
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return [];

    const sekolahMap = buildSekolahKabMap();
    const rows = dataSheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues();
    const byMonth = {};

    rows.forEach(r => {
      if (!String(r[0] || '').trim()) return;
      const inputD = parseDateSafe(r[1]);
      const tglSkppD = parseDateSafe(r[11]);
      const d = tglSkppD || inputD;
      if (!d) return;

      const monthKey = Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM');
      const monthLabel = formatBulanIndonesia(d);

      if (!byMonth[monthKey]) {
        byMonth[monthKey] = {
          bulan: monthKey, label: monthLabel, total: 0,
          skpp: 0, perubahan: 0, kekurangan: 0, administrasi: 0,
          selesai: 0, entries: []
        };
      }

      const m = byMonth[monthKey];
      m.total++;
      const kat = String(r[8] || '').trim();
      if (kat === 'Penghentian Gaji & SKPP') m.skpp++;
      else if (kat === 'Perubahan Data Gaji') m.perubahan++;
      else if (kat === 'Kekurangan & Gaji Susulan') m.kekurangan++;
      else if (kat === 'Administrasi Gaji') m.administrasi++;
      if (normalizeStatusValue(r[10]) === 'Selesai') m.selesai++;

      const wil = resolveWilayah(r[5], r[6], sekolahMap);
      m.entries.push({
        id: String(r[0] || '').trim(),
        timestamp: inputD ? Utilities.formatDate(inputD, 'Asia/Jakarta', 'dd/MM/yyyy') : '',
        nip: r[2], namaPemohon: r[3], kabKota: wil.kabKota,
        satuanKerja: wil.satuanKerja, unitKerja: r[6],
        kategoriUtama: kat, urusan: r[9], status: String(r[10] || '').trim() || 'Menunggu Verifikasi',
        tglSkpp: tglSkppD ? Utilities.formatDate(tglSkppD, 'Asia/Jakarta', 'dd/MM/yyyy') : String(r[11] || '').trim(),
        noSkpp: r[12] || '',
        operator: r[14]
      });
    });

    return Object.values(byMonth).sort((a, b) => b.bulan.localeCompare(a.bulan));
  } catch (error) {
    Logger.log('Error getMonthlyRecapData: ' + error.message);
    return { status: 'error', message: 'Gagal memuat rekap bulanan: ' + error.message };
  }
}

// ============================================================
// TRACKING PUBLIK & FEEDBACK
// ============================================================
function searchPublicData(keyword) {
  try {
    const cleanKey = String(keyword || '').trim();
    if (cleanKey.length < 3) {
      return { status: 'error', message: 'Masukkan minimal 3 karakter (Nama, NIP, atau ID Registrasi).' };
    }
    const dataSheet = getOrCreateSheet(CONFIG.SHEETS.DATA);
    const lastRow = dataSheet.getLastRow();
    if (lastRow <= 1) return { status: 'success', data: [] };

    const readCols = Math.max(16, Math.min(dataSheet.getLastColumn(), 22));
    const rows = dataSheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
    const key = cleanKey.toLowerCase();
    const keyDigits = cleanKey.replace(/\D/g, '');
    const results = [];

    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (!String(r[0] || '').trim()) continue;
      const id = String(r[0]).trim().toLowerCase();
      const nip = String(r[2] || '').replace(/\D/g, '');
      const nama = String(r[3] || '').toLowerCase();

      const matchId = id.includes(key);
      const matchNip = keyDigits.length >= 4 && nip.includes(keyDigits);
      const matchNama = nama.includes(key);

      if (matchId || matchNip || matchNama) {
        const tglSkppD = parseDateSafe(r[11]);
        const adaSts = String(r[17] || '').trim().toLowerCase() === 'ya';
        results.push({
          id: String(r[0]).trim(),
          timestamp: formatDateId(r[1], true),
          nip: r[2],
          namaPemohon: r[3],
          statusPegawai: String(r[16] || '').trim().toUpperCase(),
          jabatan: r[4] || '',
          kabKota: r[5] || '',
          asalSekolah: r[6] || '',
          kategoriUtama: r[8] || '',
          urusan: r[9] || '',
          status: String(r[10] || '').trim() || 'Menunggu Verifikasi',
          tglSkpp: tglSkppD ? Utilities.formatDate(tglSkppD, 'Asia/Jakarta', 'dd/MM/yyyy') : (r[11] || ''),
          noSkpp: r[12] || '',
          keterangan: stripDokumenUrl(r[13] || ''),
          adaKelebihanBayar: adaSts ? 'Ya' : 'Tidak',
          statusSetorSts: adaSts ? (String(r[20] || '').trim() || 'Belum Setor') : '',
          updateTerakhir: r[15] || ''
        });
        if (results.length >= 25) break;
      }
    }
    return { status: 'success', data: results, truncated: results.length >= 25 };
  } catch (error) {
    return { status: 'error', message: 'Gagal mencari data: ' + error.message };
  }
}

function submitFeedback(token, feedbackData) {
  const session = verifySession(token);
  if (!session) return unauthorizedResponse();
  if (!feedbackData) return { status: 'error', message: 'Data masukan tidak lengkap.' };

  const ratings = [
    Number(feedbackData.kemudahanAkses),
    Number(feedbackData.tampilanUI),
    Number(feedbackData.fiturPelacakan),
    Number(feedbackData.kecepatanSistem)
  ];
  if (ratings.some(n => !Number.isInteger(n) || n < 1 || n > 5)) {
    return { status: 'error', message: 'Semua penilaian harus berupa angka 1 hingga 5.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet(CONFIG.SHEETS.FEEDBACK);
    const tsStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');
    sheet.appendRow([
      "'" + tsStr,
      String(feedbackData.peran || '-').trim() || '-',
      String(feedbackData.unitKerja || '-').trim() || '-',
      ratings[0],
      ratings[1],
      ratings[2],
      ratings[3],
      String(feedbackData.fiturMembantu || '-').trim() || '-',
      String(feedbackData.kendala || '-').trim() || '-',
      String(feedbackData.saran || '-').trim() || '-',
      String(feedbackData.rekomendasi || '-').trim() || '-'
    ]);
    return { status: 'success', message: 'Terima kasih! Masukan Anda berhasil disimpan.' };
  } catch (error) {
    return { status: 'error', message: 'Gagal menyimpan masukan: ' + error.message };
  } finally {
    lock.releaseLock();
  }
}