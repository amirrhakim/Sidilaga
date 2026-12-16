// ============================================================
// HELPER V.3: PNS/PPPK, STS, CHECKLIST SOP, RESI QR, AUDIT TRAIL
// ============================================================
function sanitizeNipField(inputEl) {
    if (!inputEl) return;
    var clean = String(inputEl.value || '').replace(/\D/g, '').slice(0, 18);
    if (inputEl.value !== clean) inputEl.value = clean;
}

function formatRupiah(num) {
    var n = parseInt(String(num === undefined || num === null ? '0' : num).replace(/\D/g, ''), 10) || 0;
    return 'Rp ' + n.toLocaleString('id-ID');
}

function normalizeStatusClient(rawStatus) {
    var st = String(rawStatus || '').trim();
    if (!st || st === 'Pending') return 'Menunggu Verifikasi';
    if (st === 'Diterima') return 'Selesai';
    if (st === 'Ditolak') return 'Revisi (TMS)';
    return st;
}

function getPegawaiBadge(statusPegawai) {
    var sp = String(statusPegawai || '').trim().toUpperCase();
    if (sp === 'PNS') return '<span class="pegawai-badge pns">PNS</span>';
    if (sp === 'PPPK') return '<span class="pegawai-badge pppk">PPPK</span>';
    return '';
}

function getStsBadge(item) {
    if (!item || item.adaKelebihanBayar !== 'Ya') return '';
    if (item.statusSetorSts === 'Sudah Setor') {
        return '<div><span class="sts-badge lunas">✓ STS Lunas' + (item.nomorSts ? ': ' + escapeHtml(item.nomorSts) : '') + '</span></div>';
    }
    var nom = item.nominalKelebihanBayar ? (' (' + formatRupiah(item.nominalKelebihanBayar) + ')') : '';
    return '<div><span class="sts-badge belum">💰 STS Belum Setor' + escapeHtml(nom) + '</span></div>';
}

function toggleStsFields(prefix) {
    var selId = prefix === 'input' ? 'adaKelebihanBayar' : (prefix === 'edit' ? 'editAdaKelebihanBayar' : 'upAdaKelebihanBayar');
    var boxId = prefix === 'input' ? 'inputStsFields' : (prefix === 'edit' ? 'editStsFields' : 'upStsFields');
    var nomId = prefix === 'input' ? 'nominalKelebihanBayar' : (prefix === 'edit' ? 'editNominalKelebihanBayar' : 'upNominalKelebihanBayar');
    var noId = prefix === 'input' ? 'nomorSts' : (prefix === 'edit' ? 'editNomorSts' : 'upNomorSts');
    var stId = prefix === 'input' ? 'statusSetorSts' : (prefix === 'edit' ? 'editStatusSetorSts' : 'upStatusSetorSts');

    var sel = document.getElementById(selId);
    var box = document.getElementById(boxId);
    var isYa = sel && sel.value === 'Ya';
    if (box) box.style.display = isYa ? '' : 'none';
    if (!isYa) {
        if (document.getElementById(nomId)) document.getElementById(nomId).value = '';
        if (document.getElementById(noId)) document.getElementById(noId).value = '';
        if (document.getElementById(stId)) document.getElementById(stId).value = 'Belum Setor';
    }
}

function renderSopChecklist(containerId, groupId, jenisLayanan, checkedList) {
    var group = document.getElementById(groupId);
    var container = document.getElementById(containerId);
    if (!group || !container) return;

    var syaratList = (window.checklistSyaratMapGlobal && window.checklistSyaratMapGlobal[jenisLayanan])
        ? window.checklistSyaratMapGlobal[jenisLayanan]
        : [];
    if (!syaratList || syaratList.length === 0) {
        group.style.display = 'none';
        container.innerHTML = '';
        return;
    }
    var checkedSet = new Set(Array.isArray(checkedList) ? checkedList : []);
    group.style.display = '';
    container.innerHTML = syaratList.map(function (syarat) {
        var isChecked = checkedSet.has(syarat);
        return '<label class="checklist-item' + (isChecked ? ' checked' : '') + '">' +
            '<input type="checkbox" value="' + escapeHtml(syarat) + '" ' + (isChecked ? 'checked' : '') +
            ' onchange="this.parentElement.classList.toggle(\'checked\', this.checked)" />' +
            '<span>' + escapeHtml(syarat) + '</span>' +
            '</label>';
    }).join('');
}

function getCheckedSopItems(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return [];
    var result = [];
    container.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
        result.push(cb.value);
    });
    return result;
}

function getUncheckedSopItems(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return [];
    var result = [];
    container.querySelectorAll('input[type="checkbox"]:not(:checked)').forEach(function (cb) {
        result.push(cb.value);
    });
    return result;
}

function toggleAllChecklist(containerId, state) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
        cb.checked = !!state;
        if (cb.parentElement) cb.parentElement.classList.toggle('checked', !!state);
    });
}

function fillTmsFromChecklist() {
    var missing = getUncheckedSopItems('upChecklistList');
    if (missing.length === 0) {
        showToast('Semua syarat pada checklist SOP sudah tercentang lengkap.', 'info');
        return;
    }
    document.getElementById('upStatusSelect').value = 'Revisi (TMS)';
    var note = 'Berkas belum lengkap (TMS): ' + missing.join(', ') + '.';
    document.getElementById('upKeterangan').value = note;
    showToast('Catatan Revisi (TMS) berhasil diisi dari ' + missing.length + ' syarat yang belum lengkap.', 'info');
}

function generateQrSvgTag(text) {
    try {
        if (typeof qrcode === 'function') {
            var qr = qrcode(0, 'M');
            qr.addData(String(text || ''));
            qr.make();
            return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        }
    } catch (e) {
        console.warn('QR generation error:', e);
    }
    return '';
}

var DEFAULT_OFFICIAL_SIGNATORIES = {
    pengelolaGaji: {
        jabatan: 'PENGELOLA GAJI',
        nama: 'DAHLIA ISTIQMA, SE',
        pangkat: 'Penata / III.c',
        nip: 'NIP. 198103092012122002'
    },
    kasubbagKeuangan: {
        jabatan: 'KASUBBAG KEUANGAN',
        nama: 'FAISYAL HARTAWAN ISMA, SE, M.E',
        pangkat: 'Penata Tingkat I / III.d',
        nip: 'NIP. 197606262011011002'
    },
    sekretaris: {
        labelAtas: 'MENGETAHUI',
        jabatan: 'SEKRETARIS',
        nama: 'NELLY GRACE SIPAYUNG, S.STP M.Si',
        pangkat: 'Pembina Tingkat I / IV.b',
        nip: 'NIP. 198403282003122001'
    }
};

function cloneSignatoriesObject(src) {
    var def = DEFAULT_OFFICIAL_SIGNATORIES;
    var s = (src && typeof src === 'object') ? src : {};
    var pg = (s.pengelolaGaji && typeof s.pengelolaGaji === 'object') ? s.pengelolaGaji : {};
    var kb = (s.kasubbagKeuangan && typeof s.kasubbagKeuangan === 'object') ? s.kasubbagKeuangan : {};
    var sk = (s.sekretaris && typeof s.sekretaris === 'object') ? s.sekretaris : {};
    return {
        pengelolaGaji: {
            jabatan: String(pg.jabatan !== undefined && pg.jabatan !== null ? pg.jabatan : def.pengelolaGaji.jabatan).trim() || def.pengelolaGaji.jabatan,
            nama: String(pg.nama !== undefined && pg.nama !== null ? pg.nama : def.pengelolaGaji.nama).trim(),
            pangkat: String(pg.pangkat !== undefined && pg.pangkat !== null ? pg.pangkat : def.pengelolaGaji.pangkat).trim(),
            nip: String(pg.nip !== undefined && pg.nip !== null ? pg.nip : def.pengelolaGaji.nip).trim()
        },
        kasubbagKeuangan: {
            jabatan: String(kb.jabatan !== undefined && kb.jabatan !== null ? kb.jabatan : def.kasubbagKeuangan.jabatan).trim() || def.kasubbagKeuangan.jabatan,
            nama: String(kb.nama !== undefined && kb.nama !== null ? kb.nama : def.kasubbagKeuangan.nama).trim(),
            pangkat: String(kb.pangkat !== undefined && kb.pangkat !== null ? kb.pangkat : def.kasubbagKeuangan.pangkat).trim(),
            nip: String(kb.nip !== undefined && kb.nip !== null ? kb.nip : def.kasubbagKeuangan.nip).trim()
        },
        sekretaris: {
            labelAtas: String(sk.labelAtas !== undefined && sk.labelAtas !== null ? sk.labelAtas : def.sekretaris.labelAtas).trim() || def.sekretaris.labelAtas,
            jabatan: String(sk.jabatan !== undefined && sk.jabatan !== null ? sk.jabatan : def.sekretaris.jabatan).trim() || def.sekretaris.jabatan,
            nama: String(sk.nama !== undefined && sk.nama !== null ? sk.nama : def.sekretaris.nama).trim(),
            pangkat: String(sk.pangkat !== undefined && sk.pangkat !== null ? sk.pangkat : def.sekretaris.pangkat).trim(),
            nip: String(sk.nip !== undefined && sk.nip !== null ? sk.nip : def.sekretaris.nip).trim()
        }
    };
}

var OFFICIAL_SIGNATORIES = cloneSignatoriesObject(DEFAULT_OFFICIAL_SIGNATORIES);
var OFFICIAL_SIGNATORIES_UPDATED_AT = 'Default Sistem';

function applyOfficialSignatories(sigObj, updatedAt) {
    OFFICIAL_SIGNATORIES = cloneSignatoriesObject(sigObj);
    if (updatedAt !== undefined && updatedAt !== null && String(updatedAt).trim()) {
        OFFICIAL_SIGNATORIES_UPDATED_AT = String(updatedAt).trim();
    }
    return OFFICIAL_SIGNATORIES;
}

var NAMA_BULAN_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];
var NAMA_BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// ============================================================
// HELPER TANGGAL FORMAT INDONESIA (dd/mm/yyyy)
// ============================================================
function pad2Num(n) {
    return (n < 10 ? '0' : '') + n;
}

function isValidCalendarYMD(y, m, d) {
    if (!y || y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === (m - 1) && dt.getDate() === d;
}

function isValidDateId(dmy) {
    var s = String(dmy || '').trim();
    var m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return false;
    return isValidCalendarYMD(parseInt(m[3], 10), parseInt(m[2], 10), parseInt(m[1], 10));
}

function dateIdToIso(dmy) {
    var s = String(dmy || '').trim();
    var m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (!m) return '';
    var d = parseInt(m[1], 10), mo = parseInt(m[2], 10), y = parseInt(m[3], 10);
    if (!isValidCalendarYMD(y, mo, d)) return '';
    return y + '-' + pad2Num(mo) + '-' + pad2Num(d);
}

function isoToDateId(iso) {
    var s = String(iso || '').trim();
    var m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (!m) return '';
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (!isValidCalendarYMD(y, mo, d)) return '';
    return pad2Num(d) + '/' + pad2Num(mo) + '/' + y;
}

function formatDateToId(val, keepTime) {
    var s = String(val === undefined || val === null ? '' : val).trim();
    if (!s || s === '-') return s === '-' ? '-' : '';
    var timePart = '';
    if (keepTime) {
        var tm = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
        if (tm) timePart = ' ' + tm[1];
    }
    var mIso = s.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
    if (mIso) {
        var y = parseInt(mIso[1], 10), mo = parseInt(mIso[2], 10), d = parseInt(mIso[3], 10);
        if (isValidCalendarYMD(y, mo, d)) return pad2Num(d) + '/' + pad2Num(mo) + '/' + y + timePart;
    }
    var mDmy = s.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})/);
    if (mDmy) {
        var d2 = parseInt(mDmy[1], 10), mo2 = parseInt(mDmy[2], 10), y2 = parseInt(mDmy[3], 10);
        if (isValidCalendarYMD(y2, mo2, d2)) return pad2Num(d2) + '/' + pad2Num(mo2) + '/' + y2 + timePart;
    }
    return s;
}

function onDateIdInput(inputEl, onChangeCb) {
    if (!inputEl) return;
    var digits = String(inputEl.value || '').replace(/\D/g, '').slice(0, 8);
    var formatted = digits;
    if (digits.length > 4) {
        formatted = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
    } else if (digits.length > 2) {
        formatted = digits.slice(0, 2) + '/' + digits.slice(2);
    }
    if (inputEl.value !== formatted) inputEl.value = formatted;

    if (typeof onChangeCb === 'function' && (formatted === '' || (formatted.length === 10 && isValidDateId(formatted)))) {
        onChangeCb();
    }
}

function openDateIdPicker(inputId) {
    var txtEl = document.getElementById(inputId);
    var pickerEl = document.getElementById(inputId + '_picker');
    if (!pickerEl) return;
    var iso = txtEl ? dateIdToIso(txtEl.value) : '';
    pickerEl.value = iso;
    try {
        if (typeof pickerEl.showPicker === 'function') {
            pickerEl.showPicker();
        } else {
            pickerEl.focus();
            pickerEl.click();
        }
    } catch (err) {
        pickerEl.focus();
        pickerEl.click();
    }
}

function syncDateFromNative(inputId, isoVal, onChangeCb) {
    var txtEl = document.getElementById(inputId);
    if (txtEl) {
        txtEl.value = isoVal ? isoToDateId(isoVal) : '';
    }
    if (typeof onChangeCb === 'function') onChangeCb();
}

function formatTanggalIndonesiaUpper(dateObj) {
    var d = dateObj || new Date();
    return d.getDate() + ' ' + NAMA_BULAN_ID[d.getMonth()].toUpperCase() + ' ' + d.getFullYear();
}

function getBeritaAcaraDateLabel(tahunStr) {
    var now = new Date();
    var currentYear = String(now.getFullYear());
    if (tahunStr && String(tahunStr) !== currentYear) {
        return '31 DESEMBER ' + String(tahunStr);
    }
    return formatTanggalIndonesiaUpper(now);
}

function getOfficialSignatureCss() {
    return '.ba-sign-wrap { margin-top: 24px; page-break-inside: avoid; font-family: "Times New Roman", Times, serif; font-size: 11.5px; color: #111; }' +
        '.ba-date { text-align: center; font-weight: 700; margin-bottom: 12px; letter-spacing: 0.3px; }' +
        '.ba-top-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding: 0 24px; }' +
        '.ba-box { width: 42%; text-align: center; }' +
        '.ba-bottom { width: 52%; margin: 18px auto 0; text-align: center; }' +
        '.ba-role { font-weight: 700; line-height: 1.35; }' +
        '.ba-space { height: 54px; }' +
        '.ba-name { font-weight: 700; text-decoration: underline; }' +
        '.ba-rank, .ba-nip { font-size: 11px; line-height: 1.35; }';
}

function buildOfficialSignatureHtml(tglUpper, overrideSignatories) {
    var s = overrideSignatories || OFFICIAL_SIGNATORIES;
    return '<div class="ba-sign-wrap">' +
        '<div class="ba-date">MEDAN, ' + escapeHtml(tglUpper) + '</div>' +
        '<div class="ba-top-grid">' +
        '<div class="ba-box">' +
        '<div class="ba-role">' + escapeHtml(s.pengelolaGaji.jabatan) + '</div>' +
        '<div class="ba-space"></div>' +
        '<div class="ba-name">' + escapeHtml(s.pengelolaGaji.nama) + '</div>' +
        '<div class="ba-rank">' + escapeHtml(s.pengelolaGaji.pangkat) + '</div>' +
        '<div class="ba-nip">' + escapeHtml(s.pengelolaGaji.nip) + '</div>' +
        '</div>' +
        '<div class="ba-box">' +
        '<div class="ba-role">' + escapeHtml(s.kasubbagKeuangan.jabatan) + '</div>' +
        '<div class="ba-space"></div>' +
        '<div class="ba-name">' + escapeHtml(s.kasubbagKeuangan.nama) + '</div>' +
        '<div class="ba-rank">' + escapeHtml(s.kasubbagKeuangan.pangkat) + '</div>' +
        '<div class="ba-nip">' + escapeHtml(s.kasubbagKeuangan.nip) + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="ba-bottom">' +
        '<div class="ba-role">' + escapeHtml(s.sekretaris.labelAtas) + '<br>' + escapeHtml(s.sekretaris.jabatan) + '</div>' +
        '<div class="ba-space"></div>' +
        '<div class="ba-name">' + escapeHtml(s.sekretaris.nama) + '</div>' +
        '<div class="ba-rank">' + escapeHtml(s.sekretaris.pangkat) + '</div>' +
        '<div class="ba-nip">' + escapeHtml(s.sekretaris.nip) + '</div>' +
        '</div>' +
        '</div>';
}

/**
 * Cetak dokumen HTML menjadi PDF tanpa window.open() sehingga TIDAK PERNAH
 * terblokir oleh popup blocker browser maupun kebijakan sandbox iframe.
 */
function printHtmlDocument(html, docTitle) {
    try {
        var existing = document.getElementById('sidilagaPrintFrame');
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }

        var iframe = document.createElement('iframe');
        iframe.id = 'sidilagaPrintFrame';
        iframe.setAttribute('aria-hidden', 'true');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '1px';
        iframe.style.height = '1px';
        iframe.style.border = '0';
        iframe.style.opacity = '0';
        iframe.style.pointerEvents = 'none';
        document.body.appendChild(iframe);

        var doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();

        var origTitle = document.title;
        var printed = false;
        var restored = false;

        var restoreTitle = function () {
            if (restored) return;
            restored = true;
            document.title = origTitle;
        };

        var doPrint = function () {
            if (printed) return;
            printed = true;
            try {
                if (docTitle) document.title = docTitle;
                iframe.contentWindow.onafterprint = restoreTitle;
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
                setTimeout(restoreTitle, 3000);
            } catch (err) {
                restoreTitle();
                showToast('Gagal membuka dialog cetak PDF: ' + (err && err.message ? err.message : err), 'error');
            }
        };

        var imgs = doc.getElementsByTagName('img');
        if (imgs && imgs.length > 0) {
            var loadedCount = 0;
            var totalImgs = imgs.length;
            var onImgDone = function () {
                loadedCount++;
                if (loadedCount >= totalImgs) setTimeout(doPrint, 120);
            };
            for (var i = 0; i < totalImgs; i++) {
                if (imgs[i].complete) {
                    onImgDone();
                } else {
                    imgs[i].addEventListener('load', onImgDone);
                    imgs[i].addEventListener('error', onImgDone);
                }
            }
            setTimeout(doPrint, 1200);
        } else {
            setTimeout(doPrint, 150);
        }
    } catch (e) {
        showToast('Gagal menyiapkan dokumen cetak PDF: ' + (e && e.message ? e.message : e), 'error');
    }
}

function printDigitalReceipt(item) {
    if (!item || !item.id) {
        showToast('Data berkas untuk resi tidak ditemukan.', 'error');
        return;
    }

    var baseUrl = IS_GAS_NATIVE
        ? (window.webAppUrlGlobal || window.location.href.split('?')[0])
        : (window.location.origin + window.location.pathname);
    var trackUrl = baseUrl + (baseUrl.indexOf('?') === -1 ? '?' : '&') + 'track=' + encodeURIComponent(item.id);
    var qrSvg = generateQrSvgTag(trackUrl);
    var tglCetak = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    var syaratTotal = (window.checklistSyaratMapGlobal && window.checklistSyaratMapGlobal[item.urusan])
        ? window.checklistSyaratMapGlobal[item.urusan]
        : [];
    var checkedList = Array.isArray(item.checklistDokumen) ? item.checklistDokumen : [];
    var checkedSet = new Set(checkedList);

    var checklistHtml = '';
    if (syaratTotal.length > 0) {
        checklistHtml = '<div class="section-box"><div class="section-title">Checklist Kelengkapan Dokumen (' + checkedList.length + '/' + syaratTotal.length + ')</div><ul class="chk-list">' +
            syaratTotal.map(function (s) {
                var ok = checkedSet.has(s);
                return '<li><span class="chk-mark ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓' : '○') + '</span> ' + escapeHtml(s) + '</li>';
            }).join('') + '</ul></div>';
    }

    var stsHtml = '';
    if (item.adaKelebihanBayar === 'Ya') {
        stsHtml = '<div class="sts-box"><strong>Catatan Kelebihan Bayar Gaji (STS):</strong> ' +
            escapeHtml(item.statusSetorSts || 'Belum Setor') +
            (item.nominalKelebihanBayar ? ' · Nominal: ' + escapeHtml(formatRupiah(item.nominalKelebihanBayar)) : '') +
            (item.nomorSts ? ' · No. STS: ' + escapeHtml(item.nomorSts) : '') +
            '</div>';
    }

    var logos = getOfficialLogoUrls();
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Tanda Terima Berkas - ' + escapeHtml(item.id) + '</title>' +
        '<style>' +
        'body { font-family: Arial, Helvetica, sans-serif; padding: 24px 32px; color: #111; background: #fff; }' +
        '.resi-wrap { max-width: 720px; margin: 0 auto; border: 1.5px solid #1a237e; border-radius: 10px; padding: 22px 26px; }' +
        '.kop { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 3px double #1a237e; padding-bottom: 10px; margin-bottom: 14px; text-align: center; }' +
        '.kop h1 { font-size: 13px; margin: 0; letter-spacing: 0.4px; }' +
        '.kop h2 { font-size: 16px; margin: 2px 0; color: #1a237e; }' +
        '.kop p { font-size: 10.5px; margin: 1px 0; color: #444; }' +
        '.resi-head { display: flex; justify-content: space-between; align-items: center; gap: 16px; background: #f4f6fb; border: 1px solid #d7def0; border-radius: 8px; padding: 12px 16px; margin-bottom: 14px; }' +
        '.resi-id { font-family: monospace; font-size: 18px; font-weight: 800; color: #1a237e; letter-spacing: 0.5px; }' +
        '.qr-box { width: 104px; height: 104px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }' +
        '.qr-box svg { width: 92px; height: 92px; }' +
        'table.meta { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; }' +
        'table.meta td { padding: 6px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }' +
        'table.meta td.lbl { width: 32%; font-weight: 700; color: #374151; }' +
        '.section-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-bottom: 12px; }' +
        '.section-title { font-size: 11.5px; font-weight: 700; color: #1a237e; margin-bottom: 6px; text-transform: uppercase; }' +
        '.chk-list { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 11px; }' +
        '.chk-mark.ok { color: #2e7d32; font-weight: 800; }' +
        '.chk-mark.no { color: #9ca3af; }' +
        '.sts-box { background: #fff7ed; border: 1px solid #fdba74; color: #9a3412; border-radius: 6px; padding: 8px 12px; font-size: 11.5px; margin-bottom: 12px; }' +
        '.sla-note { background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 6px; padding: 8px 12px; font-size: 11px; color: #1e3a8a; margin-bottom: 14px; }' +
        '.footer-grid { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 18px; font-size: 11.5px; }' +
        '.ttd { text-align: center; min-width: 210px; }' +
        '.ttd-space { height: 52px; }' +
        '@media print { body { padding: 8px; } .resi-wrap { border-width: 1px; } }' +
        '</style></head><body><div class="resi-wrap">' +
        '<div class="kop">' +
        '<img src="' + escapeHtml(logos.sumut) + '" alt="Logo Pemprov" onerror="this.style.display=\'none\'" style="width:52px;height:52px;object-fit:contain;" />' +
        '<div style="flex:1;"><h1>PEMERINTAH PROVINSI SUMATERA UTARA</h1><h2>DINAS PENDIDIKAN</h2><p>Subbagian Keuangan — Layanan Penggajian ASN (SIDILAGA)</p><p>Jl. Teuku Cik Ditiro No. 1-D, Medan</p></div>' +
        '<img src="' + escapeHtml(logos.disdik) + '" alt="Logo Disdik" onerror="this.style.display=\'none\'" style="width:52px;height:52px;object-fit:contain;" />' +
        '</div>' +
        '<div class="resi-head">' +
        '<div><div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Tanda Terima Digital Berkas Layanan</div>' +
        '<div class="resi-id">' + escapeHtml(item.id) + '</div>' +
        '<div style="font-size:11px;color:#475569;margin-top:4px;">Tanggal Masuk: <strong>' + escapeHtml(formatDateToId(item.timestamp, true) || tglCetak) + '</strong> · Status: <strong>' + escapeHtml(item.status || 'Menunggu Verifikasi') + '</strong></div>' +
        '<div style="font-size:10px;color:#64748b;margin-top:4px;">Pindai QR Code di samping atau masukkan ID Registrasi / NIP pada portal Tracking Publik SIDILAGA untuk memantau progres berkas.</div></div>' +
        (qrSvg ? '<div class="qr-box">' + qrSvg + '</div>' : '') +
        '</div>' +
        '<table class="meta">' +
        '<tr><td class="lbl">Nama Pemohon</td><td><strong>' + escapeHtml(item.namaPemohon) + '</strong>' + (item.statusPegawai ? ' (' + escapeHtml(item.statusPegawai) + ')' : '') + '</td></tr>' +
        '<tr><td class="lbl">NIP</td><td style="font-family:monospace;">' + escapeHtml(item.nip) + '</td></tr>' +
        '<tr><td class="lbl">Jabatan</td><td>' + escapeHtml(item.jabatan || '-') + '</td></tr>' +
        '<tr><td class="lbl">Unit Kerja / Wilayah</td><td>' + escapeHtml(item.unitKerja || '-') + ' · ' + escapeHtml(item.kabKota || '-') + ' (' + escapeHtml(item.satuanKerja || '-') + ')</td></tr>' +
        '<tr><td class="lbl">Kategori &amp; Jenis Layanan</td><td><strong>' + escapeHtml(item.kategoriUtama || '-') + '</strong> — ' + escapeHtml(item.urusan || '-') + '</td></tr>' +
        (item.keterangan ? '<tr><td class="lbl">Keterangan</td><td>' + escapeHtml(item.keterangan) + '</td></tr>' : '') +
        '</table>' +
        checklistHtml +
        stsHtml +
        '<div class="sla-note"><strong>Estimasi Standar Layanan (SLA):</strong> 3 hari kerja (Senin–Jumat) sejak berkas dinyatakan lengkap. Simpan tanda terima ini sebagai bukti pengajuan resmi.</div>' +
        '<div class="footer-grid">' +
        '<div style="font-size:10px;color:#64748b;max-width:340px;">Dicetak otomatis oleh sistem SIDILAGA pada ' + escapeHtml(tglCetak) + '.<br>Dokumen ini sah sebagai bukti penerimaan berkas layanan gaji.</div>' +
        '<div class="ttd">Medan, ' + escapeHtml(tglCetak) + '<br><strong>Petugas Penerima Berkas</strong><div class="ttd-space"></div><strong>' + escapeHtml(item.operator || (SESSION && SESSION.nama) || 'Petugas SIDILAGA') + '</strong></div>' +
        '</div></div></body></html>';

    printHtmlDocument(html, 'Tanda_Terima_SIDILAGA_' + String(item.id || ''));
}

// ============================================================
// PAGINATION
// ============================================================
function renderPagination(containerId, totalPages, currentPage, onPageChange) {
    var c = document.getElementById(containerId);
    if (totalPages <= 1) { c.innerHTML = ''; return; }
    var html = '<button ' + (currentPage === 1 ? 'disabled' : '') + ' class="pg-prev"><span class="material-icons-round" style="font-size:16px">chevron_left</span></button>';
    var maxV = 5, startP = Math.max(1, currentPage - Math.floor(maxV / 2));
    var endP = Math.min(totalPages, startP + maxV - 1);
    if (endP - startP < maxV - 1) startP = Math.max(1, endP - maxV + 1);
    if (startP > 1) { html += '<button class="pg-btn" data-page="1">1</button>'; if (startP > 2) html += '<button disabled>...</button>'; }
    for (var i = startP; i <= endP; i++) html += '<button class="pg-btn ' + (i === currentPage ? 'active' : '') + '" data-page="' + i + '">' + i + '</button>';
    if (endP < totalPages) { if (endP < totalPages - 1) html += '<button disabled>...</button>'; html += '<button class="pg-btn" data-page="' + totalPages + '">' + totalPages + '</button>'; }
    html += '<button ' + (currentPage === totalPages ? 'disabled' : '') + ' class="pg-next"><span class="material-icons-round" style="font-size:16px">chevron_right</span></button>';
    c.innerHTML = html;
    c.querySelectorAll('.pg-btn').forEach(function (b) { b.addEventListener('click', function () { var p = parseInt(b.dataset.page, 10); if (p && p !== currentPage) onPageChange(p); }); });
    var prev = c.querySelector('.pg-prev'); if (prev) prev.addEventListener('click', function () { if (currentPage > 1) onPageChange(currentPage - 1); });
    var next = c.querySelector('.pg-next'); if (next) next.addEventListener('click', function () { if (currentPage < totalPages) onPageChange(currentPage + 1); });
}

// ============================================================
// UTILITIES
// ============================================================
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getOfficialLogoUrls() {
    if (typeof IS_GAS_NATIVE !== 'undefined' && IS_GAS_NATIVE) {
        return {
            sumut: 'https://drive.google.com/thumbnail?id=1fF-AeBc8nxu4eb9IZOq84eTT9PbeYWNP&sz=w400',
            disdik: 'https://drive.google.com/thumbnail?id=160EuvOi9Oqr2n7cRck3KuumPRSqtN95m&sz=w400'
        };
    }
    var origin = (window.location && window.location.origin && window.location.origin !== 'null') ? window.location.origin : '';
    return {
        sumut: origin + '/assets/logo-sumut.png',
        disdik: origin + '/assets/logo-disdik.png'
    };
}

function sanitizeExcelCell(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number' || typeof val === 'boolean') return val;
    var s = String(val);
    if (!s || s === '-') return s;
    if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
    return s;
}

function formatWaPhone(rawHp) {
    var digits = String(rawHp || '').replace(/\D/g, '');
    if (digits.length < 9) return '';
    if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
    if (digits.indexOf('62') === 0) return digits;
    if (digits.indexOf('8') === 0) return '62' + digits;
    return digits;
}

function buildWhatsAppMessage(item) {
    var nama = String((item && item.namaPemohon) || 'Bapak/Ibu').trim();
    var id = String((item && item.id) || '-').trim();
    var layanan = String((item && item.urusan) || (item && item.kategoriUtama) || 'Layanan Gaji').trim();
    var st = String((item && item.status) || 'Menunggu Verifikasi').trim();
    var ket = String((item && item.keterangan) || '').trim();
    var baseUrl = (typeof IS_GAS_NATIVE !== 'undefined' && IS_GAS_NATIVE)
        ? (window.webAppUrlGlobal || 'https://sidilaga-disdik.vercel.app/')
        : (window.location.origin + window.location.pathname);
    var trackLink = baseUrl + (baseUrl.indexOf('?') === -1 ? '?' : '&') + 'track=' + encodeURIComponent(id);

    var lines = [
        'Yth. ' + nama + ',',
        '',
        'Berikut pembaruan status berkas layanan gaji Anda pada *SIDILAGA — Subbagian Keuangan Dinas Pendidikan Provinsi Sumatera Utara*:',
        '• ID Registrasi: *' + id + '*',
        '• Layanan: ' + layanan,
        '• Status Terbaru: *' + st + '*'
    ];

    if (st === 'Revisi (TMS)' || st === 'Ditolak') {
        lines.push('• Catatan Kelengkapan: ' + (ket || 'Mohon melengkapi berkas persyaratan yang belum terpenuhi.'));
        lines.push('', 'Mohon segera melengkapi kekurangan berkas tersebut agar proses penggajian dapat dilanjutkan.');
    } else if (st === 'Selesai' || st === 'Diterima') {
        if (item.noSkpp || item.tglSkpp) {
            lines.push('• No. SKPP: *' + (item.noSkpp || '-') + '*' + (item.tglSkpp ? ' (Tgl: ' + formatDateToId(item.tglSkpp, false) + ')' : ''));
        } else {
            lines.push('• Keterangan: Data telah diproses pada SIMGAJI Taspen dan penyesuaian nominal berlaku pada daftar gaji bulan berikutnya.');
        }
    } else if (ket) {
        lines.push('• Catatan: ' + ket);
    }

    lines.push('', 'Pantau progres berkas secara mandiri di:', trackLink, '', 'Terima kasih.', '_Subbagian Keuangan Disdikprovsu_');
    return lines.join('\n');
}

function openWhatsAppNotification(item) {
    var phone = formatWaPhone(item && item.noHp);
    if (!phone) {
        showToast('Nomor HP pemohon tidak tersedia atau kurang dari 9 digit.', 'warning');
        return;
    }
    var msg = buildWhatsAppMessage(item);
    var url = 'https://wa.me/' + encodeURIComponent(phone) + '?text=' + encodeURIComponent(msg);
    var link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

