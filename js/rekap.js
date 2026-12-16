// ============================================================
// REKAP BULANAN & TAHUNAN — Monthly & Annual Summary
// ============================================================
var monthlyRecapData = [];
var rawRecapEntries = [];
var rekapFilterInitialized = false;

function getRekapDateBasis() {
    var el = document.getElementById('rekapDateBasis');
    return (el && el.value) ? el.value : 'skpp_fallback';
}

function getRekapDateBasisLabel(basis) {
    var b = basis || getRekapDateBasis();
    if (b === 'skpp_only') return 'Khusus Tanggal SKPP';
    if (b === 'input') return 'Tanggal Input';
    return 'Tanggal SKPP (non-SKPP ikut Tgl Input)';
}

function parseFlexibleDateParts(raw) {
    var s = String(raw || '').trim();
    if (!s || s === '-') return null;
    var yyyy = 0, mm = 0, dd = 0;

    // Format YYYY-MM-DD (opsional jam)
    var mIso = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (mIso) {
        yyyy = parseInt(mIso[1], 10);
        mm = parseInt(mIso[2], 10);
        dd = parseInt(mIso[3], 10);
    } else {
        // Format DD/MM/YYYY atau DD-MM-YYYY
        var mId = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
        if (mId) {
            dd = parseInt(mId[1], 10);
            mm = parseInt(mId[2], 10);
            yyyy = parseInt(mId[3], 10);
        } else {
            // Format teks Indonesia, mis. "15 November 2026" / "15 Nov 2026"
            var mTxt = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
            if (mTxt) {
                dd = parseInt(mTxt[1], 10);
                yyyy = parseInt(mTxt[3], 10);
                var monLow = mTxt[2].toLowerCase();
                var mapBulan = {
                    jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3,
                    apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6,
                    jul: 7, juli: 7, agu: 8, ags: 8, aug: 8, agustus: 8,
                    sep: 9, sept: 9, september: 9, okt: 10, oct: 10, oktober: 10,
                    nov: 11, november: 11, des: 12, dec: 12, desember: 12
                };
                mm = mapBulan[monLow] || 0;
            }
        }
    }

    if (yyyy < 1990 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    var mmStr = (mm < 10 ? '0' : '') + mm;
    var ddStr = (dd < 10 ? '0' : '') + dd;
    return {
        year: String(yyyy),
        month: mm,
        day: dd,
        monthKey: yyyy + '-' + mmStr,
        label: NAMA_BULAN_ID[mm - 1] + ' ' + yyyy,
        display: ddStr + '/' + mmStr + '/' + yyyy,
        sortKey: String(yyyy) + mmStr + ddStr
    };
}

function rebuildMonthlyRecapBuckets(basis) {
    var activeBasis = basis || getRekapDateBasis();
    var byMonth = {};

    rawRecapEntries.forEach(function (orig) {
        var skppParts = parseFlexibleDateParts(orig.tglSkpp);
        var inputParts = parseFlexibleDateParts(orig.timestamp);
        var chosen = null;
        var fromSkpp = false;

        if (activeBasis === 'skpp_only') {
            if (!skppParts) return;
            chosen = skppParts;
            fromSkpp = true;
        } else if (activeBasis === 'input') {
            chosen = inputParts || skppParts;
            fromSkpp = false;
        } else {
            // Default: skpp_fallback (Utamakan Tanggal SKPP, non-SKPP pakai Tanggal Input)
            if (skppParts) {
                chosen = skppParts;
                fromSkpp = true;
            } else {
                chosen = inputParts;
                fromSkpp = false;
            }
        }

        if (!chosen) return;

        if (!byMonth[chosen.monthKey]) {
            byMonth[chosen.monthKey] = {
                bulan: chosen.monthKey,
                label: chosen.label,
                total: 0,
                skpp: 0,
                perubahan: 0,
                kekurangan: 0,
                administrasi: 0,
                selesai: 0,
                entries: []
            };
        }

        var m = byMonth[chosen.monthKey];
        m.total++;
        var kat = String(orig.kategoriUtama || '').trim();
        if (kat === 'Penghentian Gaji & SKPP') m.skpp++;
        else if (kat === 'Perubahan Data Gaji') m.perubahan++;
        else if (kat === 'Kekurangan & Gaji Susulan') m.kekurangan++;
        else if (kat === 'Administrasi Gaji') m.administrasi++;
        var stNorm = String(orig.status || '').trim().toLowerCase();
        if (stNorm === 'selesai' || stNorm === 'diterima') m.selesai++;

        var cloned = Object.assign({}, orig, {
            _basisDateDisplay: chosen.display,
            _basisSortKey: chosen.sortKey,
            _tglSkppDisplay: skppParts ? skppParts.display : '-',
            _isFromSkpp: fromSkpp
        });
        m.entries.push(cloned);
    });

    monthlyRecapData = Object.values(byMonth).sort(function (a, b) {
        return b.bulan.localeCompare(a.bulan);
    });
}

function onRekapDateBasisChange() {
    rebuildMonthlyRecapBuckets(getRekapDateBasis());
    populateRekapFilters();
    renderMonthlyRecap();
}

function toggleActionDropdown(btn, evt) {
    if (evt) evt.stopPropagation();
    var wrap = btn ? btn.closest('.action-dropdown') : null;
    if (!wrap) return;
    var wasOpen = wrap.classList.contains('open');
    closeAllActionDropdowns();
    if (!wasOpen) wrap.classList.add('open');
}

function closeAllActionDropdowns() {
    document.querySelectorAll('.action-dropdown.open').forEach(function (el) {
        el.classList.remove('open');
    });
}

document.addEventListener('click', function () {
    closeAllActionDropdowns();
});

function loadMonthlyRecap(forceRefresh) {
    if (!forceRefresh && CLIENT_CACHE.recap && isCacheFresh(CLIENT_CACHE.recapAt)) {
        rawRecapEntries = CLIENT_CACHE.recap.slice();
        rebuildMonthlyRecapBuckets(getRekapDateBasis());
        populateRekapFilters();
        renderMonthlyRecap();
        return;
    }
    showLoading();
    google.script.run
        .withSuccessHandler(function (data) {
            hideLoading();
            if (handleUnauthorized(data)) return;
            if (data && data.status === 'error') {
                showToast(data.message, 'error');
                return;
            }
            var serverMonths = Array.isArray(data) ? data : [];
            var flattened = [];
            serverMonths.forEach(function (m) {
                if (m && Array.isArray(m.entries)) {
                    m.entries.forEach(function (e) { flattened.push(e); });
                }
            });
            rawRecapEntries = flattened;
            CLIENT_CACHE.recap = flattened.slice();
            CLIENT_CACHE.recapAt = Date.now();
            rebuildMonthlyRecapBuckets(getRekapDateBasis());
            populateRekapFilters();
            renderMonthlyRecap();
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal memuat rekap: ' + e.message, 'error'); })
        .getMonthlyRecapData(SESSION.token);
}

function getSelectedAnnualYear() {
    var tahunSel = document.getElementById('rekapFilterTahun');
    if (tahunSel && tahunSel.value) return String(tahunSel.value);
    return String(new Date().getFullYear());
}

function populateRekapFilters() {
    var tahunSel = document.getElementById('rekapFilterTahun');
    if (!tahunSel) return;

    var currentYear = String(new Date().getFullYear());
    var prevTahun = tahunSel.value;
    var yearSet = new Set(monthlyRecapData.map(function (m) { return String(m.bulan || '').slice(0, 4); }).filter(Boolean));
    yearSet.add(currentYear);
    var years = Array.from(yearSet).sort().reverse();

    tahunSel.innerHTML = '<option value="">Semua Tahun</option>' + years.map(function (y) {
        return '<option value="' + escapeHtml(y) + '">' + escapeHtml(y) + (y === currentYear ? ' (Tahun Berjalan)' : '') + '</option>';
    }).join('');

    if (!rekapFilterInitialized) {
        tahunSel.value = currentYear;
        rekapFilterInitialized = true;
    } else if (prevTahun && years.indexOf(prevTahun) !== -1) {
        tahunSel.value = prevTahun;
    } else {
        tahunSel.value = '';
    }

    syncRekapBulanOptions();
}

function syncRekapBulanOptions() {
    var tahunSel = document.getElementById('rekapFilterTahun');
    var bulanSel = document.getElementById('rekapFilterBulan');
    if (!bulanSel) return;
    var fTahun = tahunSel ? tahunSel.value : '';
    var prevBulan = bulanSel.value;

    var allowedMonths = fTahun
        ? monthlyRecapData.filter(function (m) { return String(m.bulan || '').slice(0, 4) === fTahun; })
        : monthlyRecapData;

    bulanSel.innerHTML = '<option value="">Semua Bulan</option>' + allowedMonths.map(function (m) {
        return '<option value="' + escapeHtml(m.bulan) + '">' + escapeHtml(m.label) + '</option>';
    }).join('');
    if (prevBulan && allowedMonths.some(function (m) { return m.bulan === prevBulan; })) {
        bulanSel.value = prevBulan;
    } else {
        bulanSel.value = '';
    }
}

function onRekapTahunChange() {
    syncRekapBulanOptions();
    renderMonthlyRecap();
}

function toggleMonthDetail(bulanKey) {
    var el = document.getElementById('rekap-detail-' + bulanKey);
    var btn = document.getElementById('rekap-toggle-' + bulanKey);
    if (!el) return;
    var isHidden = (el.style.display === 'none');
    el.style.display = isHidden ? 'block' : 'none';
    if (btn) btn.innerHTML = isHidden
        ? '<span class="material-icons-round">expand_less</span> Tutup Rincian'
        : '<span class="material-icons-round">expand_more</span> Lihat Rincian';
}

function parseDisplayDateSortKey(ddmmyyyy) {
    var p = String(ddmmyyyy || '').split('/');
    if (p.length === 3) return p[2] + p[1].padStart(2, '0') + p[0].padStart(2, '0');
    return String(ddmmyyyy || '');
}

function buildAnnualRecap(tahun) {
    var targetYear = String(tahun || new Date().getFullYear());
    var monthLookup = {};
    monthlyRecapData.forEach(function (m) {
        if (String(m.bulan || '').slice(0, 4) === targetYear) {
            monthLookup[m.bulan] = m;
        }
    });

    var months = [];
    var totals = {
        total: 0, skpp: 0, perubahan: 0, kekurangan: 0, administrasi: 0,
        selesai: 0, belumSelesai: 0, persenSelesai: 0, bulanAktif: 0
    };

    // Siapkan urutan layanan baku dari kategoriLayananMapGlobal
    var serviceRowsMap = {};
    var serviceOrder = [];
    var katMap = window.kategoriLayananMapGlobal || {};
    Object.keys(katMap).forEach(function (kat) {
        var arr = Array.isArray(katMap[kat]) ? katMap[kat] : [];
        arr.forEach(function (item) {
            var nama = (typeof item === 'string') ? item : (item && item.nama ? item.nama : '');
            if (!nama) return;
            if (!serviceRowsMap[nama]) {
                serviceRowsMap[nama] = {
                    kategori: kat,
                    layanan: nama,
                    counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                    total: 0
                };
                serviceOrder.push(nama);
            }
        });
    });

    // Siapkan urutan wilayah baku (Cabdis I-XIV + Dinas + UPTD)
    var wilayahMap = {};
    var wilayahOrder = CABDIS_ORDER.slice();
    wilayahOrder.forEach(function (w) {
        wilayahMap[w] = {
            satuanKerja: w, total: 0, skpp: 0, perubahan: 0,
            kekurangan: 0, administrasi: 0, selesai: 0, persenSelesai: 0
        };
    });

    var colTotals = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var allEntries = [];

    for (var idx = 0; idx < 12; idx++) {
        var mm = (idx + 1 < 10 ? '0' : '') + (idx + 1);
        var key = targetYear + '-' + mm;
        var src = monthLookup[key] || null;
        var total = src ? (src.total || 0) : 0;
        var skpp = src ? (src.skpp || 0) : 0;
        var perubahan = src ? (src.perubahan || 0) : 0;
        var kekurangan = src ? (src.kekurangan || 0) : 0;
        var administrasi = src ? (src.administrasi || 0) : 0;
        var selesai = src ? (src.selesai || 0) : 0;
        var belumSelesai = Math.max(0, total - selesai);
        var persen = total > 0 ? Math.round((selesai / total) * 100) : 0;
        var entries = src && Array.isArray(src.entries) ? src.entries.slice() : [];

        // Urutkan kronologis di dalam bulan sesuai basis tanggal aktif
        entries.sort(function (a, b) {
            var ka = a._basisSortKey || parseDisplayDateSortKey(a.timestamp);
            var kb = b._basisSortKey || parseDisplayDateSortKey(b.timestamp);
            return ka.localeCompare(kb);
        });

        if (total > 0) totals.bulanAktif++;
        totals.total += total;
        totals.skpp += skpp;
        totals.perubahan += perubahan;
        totals.kekurangan += kekurangan;
        totals.administrasi += administrasi;
        totals.selesai += selesai;
        totals.belumSelesai += belumSelesai;

        months.push({
            index: idx,
            bulan: key,
            namaBulan: NAMA_BULAN_ID[idx],
            label: NAMA_BULAN_ID[idx] + ' ' + targetYear,
            total: total,
            skpp: skpp,
            perubahan: perubahan,
            kekurangan: kekurangan,
            administrasi: administrasi,
            selesai: selesai,
            belumSelesai: belumSelesai,
            persenSelesai: persen,
            entries: entries
        });

        entries.forEach(function (e) {
            allEntries.push(e);

            // Hitung matriks jenis layanan
            var layananName = String(e.urusan || 'Lainnya').trim() || 'Lainnya';
            var katName = String(e.kategoriUtama || 'Lainnya').trim() || 'Lainnya';
            if (!serviceRowsMap[layananName]) {
                serviceRowsMap[layananName] = {
                    kategori: katName,
                    layanan: layananName,
                    counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                    total: 0
                };
                serviceOrder.push(layananName);
            }
            serviceRowsMap[layananName].counts[idx]++;
            serviceRowsMap[layananName].total++;
            colTotals[idx]++;

            // Hitung rekap per wilayah
            var skName = String(e.satuanKerja || 'Lainnya').trim() || 'Lainnya';
            if (!wilayahMap[skName]) {
                wilayahMap[skName] = {
                    satuanKerja: skName, total: 0, skpp: 0, perubahan: 0,
                    kekurangan: 0, administrasi: 0, selesai: 0, persenSelesai: 0
                };
                wilayahOrder.push(skName);
            }
            var wObj = wilayahMap[skName];
            wObj.total++;
            if (katName === 'Penghentian Gaji & SKPP') wObj.skpp++;
            else if (katName === 'Perubahan Data Gaji') wObj.perubahan++;
            else if (katName === 'Kekurangan & Gaji Susulan') wObj.kekurangan++;
            else if (katName === 'Administrasi Gaji') wObj.administrasi++;
            if (isEntrySelesai(e)) wObj.selesai++;
        });
    }

    totals.persenSelesai = totals.total > 0 ? Math.round((totals.selesai / totals.total) * 100) : 0;

    var serviceMatrix = serviceOrder.map(function (nama) { return serviceRowsMap[nama]; });
    var wilayahSummary = wilayahOrder.map(function (w) {
        var obj = wilayahMap[w];
        obj.persenSelesai = obj.total > 0 ? Math.round((obj.selesai / obj.total) * 100) : 0;
        return obj;
    });

    return {
        tahun: targetYear,
        months: months,
        totals: totals,
        serviceMatrix: serviceMatrix,
        serviceColTotals: colTotals,
        wilayahSummary: wilayahSummary,
        allEntries: allEntries
    };
}

function renderMonthlyRecap() {
    var container = document.getElementById('rekapContent');
    var fTahun = document.getElementById('rekapFilterTahun') ? document.getElementById('rekapFilterTahun').value : '';
    var fBulan = document.getElementById('rekapFilterBulan') ? document.getElementById('rekapFilterBulan').value : '';
    var annualYear = getSelectedAnnualYear();
    var annual = buildAnnualRecap(annualYear);

    var filteredMonths = monthlyRecapData.filter(function (m) {
        if (fBulan && m.bulan !== fBulan) return false;
        if (fTahun && String(m.bulan || '').slice(0, 4) !== fTahun) return false;
        return true;
    });

    var html = '';

    // 1. KARTU REKAPITULASI TAHUNAN (JANUARI s/d DESEMBER)
    html += '<div class="glass-card" style="margin-bottom:20px;">';
    html += '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">';
    html += '<div>';
    html += '<h3 style="font-size:16px;font-weight:700;color:var(--accent-blue);margin:0 0 4px 0;">📊 Rekapitulasi Tahunan ' + escapeHtml(annual.tahun) + ' (Januari s/d Desember)</h3>';
    html += '<p style="font-size:12.5px;color:var(--text-muted);margin:0;">Total <strong>' + annual.totals.total + '</strong> layanan · Selesai: <strong style="color:var(--accent-green);">' + annual.totals.selesai + ' (' + annual.totals.persenSelesai + '%)</strong> · ' + annual.totals.bulanAktif + ' dari 12 bulan terisi · Basis: <strong>' + escapeHtml(getRekapDateBasisLabel()) + '</strong></p>';
    html += '</div>';
    html += '<div style="display:flex;gap:8px;flex-wrap:wrap;">';
    html += '<div class="action-dropdown">' +
        '<button type="button" class="btn btn-success btn-sm" onclick="toggleActionDropdown(this, event)">' +
        '<span class="material-icons-round">download</span> Export Excel <span class="material-icons-round" style="font-size:16px;">arrow_drop_down</span></button>' +
        '<div class="action-dropdown-menu">' +
        '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();exportAnnualExcel(\'' + escapeHtml(annual.tahun) + '\')">' +
        '<span class="material-icons-round">description</span> Rekap Tahunan Umum (.xlsx)</button>' +
        '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();exportServiceRecapExcel(\'year\', \'' + escapeHtml(annual.tahun) + '\')">' +
        '<span class="material-icons-round">table_chart</span> Per Kategori &amp; Jenis Layanan (.xlsx)</button>' +
        '</div></div>';
    html += '<div class="action-dropdown">' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="toggleActionDropdown(this, event)">' +
        '<span class="material-icons-round">print</span> Cetak PDF <span class="material-icons-round" style="font-size:16px;">arrow_drop_down</span></button>' +
        '<div class="action-dropdown-menu">' +
        '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();printAnnualRecap(\'' + escapeHtml(annual.tahun) + '\')">' +
        '<span class="material-icons-round">picture_as_pdf</span> PDF Rekap Tahunan (2 Hal)</button>' +
        '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();printServiceRecap(\'year\', \'' + escapeHtml(annual.tahun) + '\')">' +
        '<span class="material-icons-round">summarize</span> PDF Per Kategori &amp; Rincian Nama</button>' +
        '</div></div>';
    html += '</div></div>';

    html += '<div class="table-container"><table class="data-table" style="min-width:820px;font-size:12px;">';
    html += '<thead><tr>' +
        '<th style="width:40px;text-align:center;">No</th>' +
        '<th>Bulan</th>' +
        '<th style="text-align:center;">Total</th>' +
        '<th style="text-align:center;">Penghentian &amp; SKPP</th>' +
        '<th style="text-align:center;">Perubahan Data</th>' +
        '<th style="text-align:center;">Kekurangan &amp; Susulan</th>' +
        '<th style="text-align:center;">Administrasi</th>' +
        '<th style="text-align:center;">Selesai</th>' +
        '<th style="text-align:center;">Belum Selesai</th>' +
        '<th style="text-align:center;">% Selesai</th>' +
        '</tr></thead><tbody>';

    annual.months.forEach(function (m, idx) {
        var isSelectedMonth = (fBulan && fBulan === m.bulan);
        var isEmpty = (m.total === 0);
        var rowStyle = isSelectedMonth
            ? 'background:rgba(26,35,126,0.08);'
            : (isEmpty ? 'color:var(--text-muted);opacity:0.72;' : '');
        html += '<tr style="' + rowStyle + '">' +
            '<td style="text-align:center;color:var(--text-muted);">' + (idx + 1) + '</td>' +
            '<td style="font-weight:600;' + (isEmpty ? 'color:var(--text-muted);' : 'color:var(--text-primary);') + '">' + escapeHtml(m.namaBulan) + ' ' + escapeHtml(annual.tahun) + '</td>' +
            '<td style="text-align:center;font-weight:700;' + (isEmpty ? '' : 'color:var(--accent-blue);') + '">' + m.total + '</td>' +
            '<td style="text-align:center;">' + m.skpp + '</td>' +
            '<td style="text-align:center;">' + m.perubahan + '</td>' +
            '<td style="text-align:center;">' + m.kekurangan + '</td>' +
            '<td style="text-align:center;">' + m.administrasi + '</td>' +
            '<td style="text-align:center;font-weight:600;' + (isEmpty ? '' : 'color:var(--accent-green);') + '">' + m.selesai + '</td>' +
            '<td style="text-align:center;' + (m.belumSelesai > 0 ? 'color:#d97706;font-weight:600;' : '') + '">' + m.belumSelesai + '</td>' +
            '<td style="text-align:center;font-weight:600;">' + (m.total > 0 ? (m.persenSelesai + '%') : '-') + '</td>' +
            '</tr>';
    });

    html += '<tr style="background:rgba(26,35,126,0.08);font-weight:700;">' +
        '<td colspan="2" style="color:var(--accent-blue);">TOTAL TAHUN ' + escapeHtml(annual.tahun) + '</td>' +
        '<td style="text-align:center;color:var(--accent-blue);">' + annual.totals.total + '</td>' +
        '<td style="text-align:center;">' + annual.totals.skpp + '</td>' +
        '<td style="text-align:center;">' + annual.totals.perubahan + '</td>' +
        '<td style="text-align:center;">' + annual.totals.kekurangan + '</td>' +
        '<td style="text-align:center;">' + annual.totals.administrasi + '</td>' +
        '<td style="text-align:center;color:var(--accent-green);">' + annual.totals.selesai + '</td>' +
        '<td style="text-align:center;color:' + (annual.totals.belumSelesai > 0 ? '#d97706' : 'var(--text-muted)') + ';">' + annual.totals.belumSelesai + '</td>' +
        '<td style="text-align:center;color:var(--accent-blue);">' + (annual.totals.total > 0 ? (annual.totals.persenSelesai + '%') : '-') + '</td>' +
        '</tr>';
    html += '</tbody></table></div></div>';

    // 2. Kartu Per Bulan (Expand/Collapse + Cetak PDF + Export Excel .xlsx)
    if (filteredMonths.length === 0) {
        html += '<div class="glass-card"><div class="empty-state"><span class="material-icons-round">event_busy</span><h3>Belum Ada Rincian Bulanan</h3><p>Belum ada berkas layanan yang tercatat pada periode yang dipilih.</p></div></div>';
        container.innerHTML = html;
        return;
    }

    var expandDefault = (filteredMonths.length === 1);
    filteredMonths.forEach(function (month) {
        html += '<div class="glass-card" style="margin-bottom:18px;">';
        html += '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">';
        html += '<div>';
        html += '<h3 style="font-size:17px;font-weight:700;color:var(--accent-blue);margin-bottom:4px;">📅 ' + escapeHtml(month.label) + '</h3>';
        html += '<p style="font-size:13px;color:var(--text-muted);margin:0;">Total <strong>' + month.total + '</strong> layanan · Selesai: <strong style="color:var(--accent-green);">' + (month.selesai || 0) + '</strong></p>';
        html += '</div>';
        html += '<div style="display:flex;gap:8px;flex-wrap:wrap;">';
        html += '<button type="button" class="btn btn-secondary btn-sm" id="rekap-toggle-' + escapeHtml(month.bulan) + '" onclick="toggleMonthDetail(\'' + escapeHtml(month.bulan) + '\')">';
        html += expandDefault
            ? '<span class="material-icons-round">expand_less</span> Tutup Rincian</button>'
            : '<span class="material-icons-round">expand_more</span> Lihat Rincian</button>';
        html += '<div class="action-dropdown">' +
            '<button type="button" class="btn btn-success btn-sm" onclick="toggleActionDropdown(this, event)">' +
            '<span class="material-icons-round">download</span> Export Excel <span class="material-icons-round" style="font-size:16px;">arrow_drop_down</span></button>' +
            '<div class="action-dropdown-menu">' +
            '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();exportMonthExcel(\'' + escapeHtml(month.bulan) + '\')">' +
            '<span class="material-icons-round">description</span> Rekap Bulanan (.xlsx)</button>' +
            '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();exportServiceRecapExcel(\'month\', \'' + escapeHtml(month.bulan) + '\')">' +
            '<span class="material-icons-round">table_chart</span> Per Kategori &amp; Jenis Layanan (.xlsx)</button>' +
            '</div></div>';
        html += '<div class="action-dropdown">' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="toggleActionDropdown(this, event)">' +
            '<span class="material-icons-round">print</span> Cetak PDF <span class="material-icons-round" style="font-size:16px;">arrow_drop_down</span></button>' +
            '<div class="action-dropdown-menu">' +
            '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();printMonthRecap(\'' + escapeHtml(month.bulan) + '\')">' +
            '<span class="material-icons-round">picture_as_pdf</span> PDF Rekap Bulanan</button>' +
            '<button type="button" class="action-dropdown-item" onclick="closeAllActionDropdowns();printServiceRecap(\'month\', \'' + escapeHtml(month.bulan) + '\')">' +
            '<span class="material-icons-round">summarize</span> PDF Per Kategori &amp; Rincian Nama</button>' +
            '</div></div>';
        html += '</div></div>';

        // Summary badges
        html += '<div style="display:flex;flex-wrap:wrap;gap:10px;">';
        var badges = [
            { label: 'Penghentian & SKPP', val: month.skpp || 0, cls: 'pensiun' },
            { label: 'Perubahan Data Gaji', val: month.perubahan || 0, cls: 'kgb' },
            { label: 'Kekurangan & Susulan', val: month.kekurangan || 0, cls: 'kp' },
            { label: 'Administrasi Gaji', val: month.administrasi || 0, cls: 'mutasi' },
            { label: 'Selesai', val: month.selesai || 0, cls: 'kp' }
        ];
        badges.forEach(function (b) {
            html += '<div style="padding:7px 12px;border-radius:8px;background:rgba(0,0,0,0.02);border:1px solid var(--border-glass);font-size:12px;">';
            html += '<span class="urusan-badge ' + b.cls + '" style="margin-right:6px;">' + b.label + '</span>';
            html += '<strong>' + b.val + '</strong></div>';
        });
        html += '</div>';

        // Detail table (collapsible)
        html += '<div id="rekap-detail-' + escapeHtml(month.bulan) + '" style="display:' + (expandDefault ? 'block' : 'none') + ';margin-top:16px;overflow-x:auto;">';
        html += '<table class="data-table" style="margin:0;">';
        html += '<thead><tr><th>No</th><th>Nama Pemohon</th><th>NIP</th><th>Kab/Kota</th><th>Satuan Kerja</th><th>Layanan</th><th>Tgl SKPP</th><th>No. SKPP</th><th>Status</th><th>Operator</th><th>Tgl Input</th></tr></thead>';
        html += '<tbody>';
        month.entries.forEach(function (e, i) {
            html += '<tr>';
            html += '<td style="color:var(--text-muted);">' + (i + 1) + '</td>';
            html += '<td>' + escapeHtml(e.namaPemohon) + '</td>';
            html += '<td style="font-family:monospace;">' + escapeHtml(e.nip) + '</td>';
            html += '<td>' + escapeHtml(e.kabKota) + '</td>';
            html += '<td>' + escapeHtml(e.satuanKerja) + '</td>';
            html += '<td><span class="urusan-badge ' + getUrusanBadgeClass(e.urusan) + '">' + escapeHtml(e.urusan) + '</span></td>';
            html += '<td style="font-family:monospace;font-size:11px;font-weight:600;color:var(--accent-blue);">' + escapeHtml(e._tglSkppDisplay || e.tglSkpp || '-') + '</td>';
            html += '<td style="font-family:monospace;font-size:11px;color:var(--accent-green);font-weight:600;">' + escapeHtml(e.noSkpp || '-') + '</td>';
            html += '<td>' + getStatusBadge(e.status) + '</td>';
            html += '<td>' + escapeHtml(e.operator) + '</td>';
            html += '<td>' + escapeHtml(e.timestamp || '-') + '</td>';
            html += '</tr>';
        });
        html += '</tbody></table></div>';
        html += '</div>';
    });

    container.innerHTML = html;
}

function appendExcelBeritaAcaraSignature(aoa, merges, totalCols, tglBaUpper) {
    var s = OFFICIAL_SIGNATORIES;
    var lastCol = totalCols - 1;
    var leftEnd = Math.max(2, Math.floor(totalCols * 0.35));
    var rightStart = Math.min(lastCol - 2, Math.ceil(totalCols * 0.65));

    var makeRow = function (leftText, rightText) {
        var row = new Array(totalCols).fill('');
        if (leftText) row[0] = sanitizeExcelCell(leftText);
        if (rightText) row[rightStart] = sanitizeExcelCell(rightText);
        return row;
    };
    var makeCenterRow = function (text) {
        var row = new Array(totalCols).fill('');
        row[0] = text ? sanitizeExcelCell(text) : '';
        return row;
    };

    aoa.push(['']);
    aoa.push(['']);

    // MEDAN, TANGGAL
    var rDate = aoa.length;
    aoa.push(makeCenterRow('MEDAN, ' + tglBaUpper));
    merges.push({ s: { r: rDate, c: 0 }, e: { r: rDate, c: lastCol } });

    // PENGELOLA GAJI | KASUBBAG KEUANGAN
    var rRoleTop = aoa.length;
    aoa.push(makeRow(s.pengelolaGaji.jabatan, s.kasubbagKeuangan.jabatan));
    merges.push({ s: { r: rRoleTop, c: 0 }, e: { r: rRoleTop, c: leftEnd } });
    merges.push({ s: { r: rRoleTop, c: rightStart }, e: { r: rRoleTop, c: lastCol } });

    // Ruang tanda tangan (4 baris)
    aoa.push(['']); aoa.push(['']); aoa.push(['']); aoa.push(['']);

    // Nama, Pangkat, NIP Pengelola Gaji & Kasubbag Keuangan
    var rNameTop = aoa.length;
    aoa.push(makeRow(s.pengelolaGaji.nama, s.kasubbagKeuangan.nama));
    merges.push({ s: { r: rNameTop, c: 0 }, e: { r: rNameTop, c: leftEnd } });
    merges.push({ s: { r: rNameTop, c: rightStart }, e: { r: rNameTop, c: lastCol } });

    var rRankTop = aoa.length;
    aoa.push(makeRow(s.pengelolaGaji.pangkat, s.kasubbagKeuangan.pangkat));
    merges.push({ s: { r: rRankTop, c: 0 }, e: { r: rRankTop, c: leftEnd } });
    merges.push({ s: { r: rRankTop, c: rightStart }, e: { r: rRankTop, c: lastCol } });

    var rNipTop = aoa.length;
    aoa.push(makeRow(s.pengelolaGaji.nip, s.kasubbagKeuangan.nip));
    merges.push({ s: { r: rNipTop, c: 0 }, e: { r: rNipTop, c: leftEnd } });
    merges.push({ s: { r: rNipTop, c: rightStart }, e: { r: rNipTop, c: lastCol } });

    aoa.push(['']);

    // MENGETAHUI / SEKRETARIS
    var rMengetahui = aoa.length;
    aoa.push(makeCenterRow(s.sekretaris.labelAtas));
    merges.push({ s: { r: rMengetahui, c: 0 }, e: { r: rMengetahui, c: lastCol } });

    var rSekretaris = aoa.length;
    aoa.push(makeCenterRow(s.sekretaris.jabatan));
    merges.push({ s: { r: rSekretaris, c: 0 }, e: { r: rSekretaris, c: lastCol } });

    // Ruang tanda tangan (4 baris)
    aoa.push(['']); aoa.push(['']); aoa.push(['']); aoa.push(['']);

    var rNameBot = aoa.length;
    aoa.push(makeCenterRow(s.sekretaris.nama));
    merges.push({ s: { r: rNameBot, c: 0 }, e: { r: rNameBot, c: lastCol } });

    var rRankBot = aoa.length;
    aoa.push(makeCenterRow(s.sekretaris.pangkat));
    merges.push({ s: { r: rRankBot, c: 0 }, e: { r: rRankBot, c: lastCol } });

    var rNipBot = aoa.length;
    aoa.push(makeCenterRow(s.sekretaris.nip));
    merges.push({ s: { r: rNipBot, c: 0 }, e: { r: rNipBot, c: lastCol } });
}

function exportAnnualExcel(tahun) {
    if (typeof XLSX === 'undefined') { showToast('Pustaka Excel (SheetJS) belum termuat.', 'error'); return; }
    var annual = buildAnnualRecap(tahun);
    var tglBaUpper = getBeritaAcaraDateLabel(annual.tahun);

    // =====================================================
    // SHEET 1: Rekap_Bulanan_Jan_Des (Ringkas 12 Bulan)
    // =====================================================
    var s1Aoa = [
        ['REKAPITULASI LAYANAN PENGGAJIAN TAHUNAN — SIDILAGA'],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA'],
        ['PERIODE: JANUARI S/D DESEMBER ' + annual.tahun + ' · BASIS: ' + getRekapDateBasisLabel().toUpperCase() + ' (PER ' + tglBaUpper + ')'],
        [''],
        ['NO', 'BULAN', 'TOTAL BERKAS', 'PENGHENTIAN & SKPP', 'PERUBAHAN DATA GAJI', 'KEKURANGAN & SUSULAN', 'ADMINISTRASI GAJI', 'SELESAI', 'BELUM SELESAI', 'CAPAIAN (%)']
    ];
    var s1Merges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 9 } }
    ];
    annual.months.forEach(function (m, idx) {
        s1Aoa.push([
            idx + 1,
            m.namaBulan + ' ' + annual.tahun,
            m.total,
            m.skpp,
            m.perubahan,
            m.kekurangan,
            m.administrasi,
            m.selesai,
            m.belumSelesai,
            m.total > 0 ? (m.persenSelesai + '%') : '0%'
        ]);
    });
    s1Aoa.push([
        '',
        'TOTAL TAHUN ' + annual.tahun,
        annual.totals.total,
        annual.totals.skpp,
        annual.totals.perubahan,
        annual.totals.kekurangan,
        annual.totals.administrasi,
        annual.totals.selesai,
        annual.totals.belumSelesai,
        annual.totals.total > 0 ? (annual.totals.persenSelesai + '%') : '0%'
    ]);
    appendExcelBeritaAcaraSignature(s1Aoa, s1Merges, 10, tglBaUpper);

    var ws1 = XLSX.utils.aoa_to_sheet(s1Aoa);
    ws1['!merges'] = s1Merges;
    ws1['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 15 }, { wch: 20 }, { wch: 20 },
        { wch: 22 }, { wch: 18 }, { wch: 12 }, { wch: 15 }, { wch: 14 }
    ];

    // =====================================================
    // SHEET 2: Matriks_Jenis_Layanan (Layanan x Jan-Des)
    // =====================================================
    var s2Aoa = [
        ['MATRIKS JUMLAH LAYANAN PENGGAJIAN PER JENIS LAYANAN — TAHUN ' + annual.tahun],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA (JANUARI S/D DESEMBER ' + annual.tahun + ')'],
        [''],
        ['NO', 'KATEGORI UTAMA', 'JENIS LAYANAN'].concat(NAMA_BULAN_SHORT).concat(['TOTAL'])
    ];
    var s2Merges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 15 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 15 } }
    ];
    annual.serviceMatrix.forEach(function (row, idx) {
        s2Aoa.push([idx + 1, sanitizeExcelCell(row.kategori), sanitizeExcelCell(row.layanan)].concat(row.counts).concat([row.total]));
    });
    s2Aoa.push(['', '', 'TOTAL KESELURUHAN'].concat(annual.serviceColTotals).concat([annual.totals.total]));

    var ws2 = XLSX.utils.aoa_to_sheet(s2Aoa);
    ws2['!merges'] = s2Merges;
    ws2['!cols'] = [
        { wch: 5 }, { wch: 25 }, { wch: 36 },
        { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 },
        { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 },
        { wch: 10 }
    ];

    // =====================================================
    // SHEET 3: Rekap_Per_Wilayah (Cabang Dinas I-XIV)
    // =====================================================
    var s3Aoa = [
        ['REKAPITULASI LAYANAN PENGGAJIAN PER WILAYAH — TAHUN ' + annual.tahun],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA (JANUARI S/D DESEMBER ' + annual.tahun + ')'],
        [''],
        ['NO', 'SATUAN KERJA / CABANG DINAS', 'TOTAL', 'PENGHENTIAN & SKPP', 'PERUBAHAN DATA GAJI', 'KEKURANGAN & SUSULAN', 'ADMINISTRASI GAJI', 'SELESAI', 'CAPAIAN (%)']
    ];
    var s3Merges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } }
    ];
    annual.wilayahSummary.forEach(function (w, idx) {
        s3Aoa.push([
            idx + 1, sanitizeExcelCell(w.satuanKerja), w.total, w.skpp, w.perubahan,
            w.kekurangan, w.administrasi, w.selesai, w.total > 0 ? (w.persenSelesai + '%') : '0%'
        ]);
    });
    s3Aoa.push([
        '', 'TOTAL KESELURUHAN', annual.totals.total, annual.totals.skpp, annual.totals.perubahan,
        annual.totals.kekurangan, annual.totals.administrasi, annual.totals.selesai,
        annual.totals.total > 0 ? (annual.totals.persenSelesai + '%') : '0%'
    ]);

    var ws3 = XLSX.utils.aoa_to_sheet(s3Aoa);
    ws3['!merges'] = s3Merges;
    ws3['!cols'] = [
        { wch: 5 }, { wch: 44 }, { wch: 10 }, { wch: 20 }, { wch: 20 },
        { wch: 22 }, { wch: 18 }, { wch: 12 }, { wch: 14 }
    ];

    // =====================================================
    // SHEET 4: BA_Rekonsiliasi_Data (Format Berita Acara)
    // =====================================================
    var s4Cols = 16;
    var s4Aoa = [
        ['LAPORAN PEMUTAKHIRAN DATA KEPEGAWAIAN'],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA'],
        ['PER ' + tglBaUpper],
        [''],
        ['NO', 'ID REGISTRASI', 'TANGGAL', 'NIP', 'NAMA PEGAWAI', 'STATUS PEGAWAI', 'KAB / KOTA', 'SATUAN KERJA', 'UNIT KERJA', 'KATEGORI LAYANAN', 'JENIS LAYANAN', 'TGL SKPP', 'NO SKPP', 'STATUS', 'KETERANGAN', 'OPERATOR']
    ];
    var s4Merges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: s4Cols - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: s4Cols - 1 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: s4Cols - 1 } }
    ];
    var dataStartRow = 5;
    if (annual.allEntries.length === 0) {
        s4Aoa.push(['-', 'Belum ada data layanan pada tahun ' + annual.tahun, '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
        s4Merges.push({ s: { r: dataStartRow, c: 1 }, e: { r: dataStartRow, c: s4Cols - 1 } });
    } else {
        annual.allEntries.forEach(function (e, idx) {
            s4Aoa.push([
                idx + 1,
                sanitizeExcelCell(e.id || ''),
                sanitizeExcelCell(formatDateToId(e.timestamp, false) || ''),
                String(e.nip || ''),
                sanitizeExcelCell(e.namaPemohon || ''),
                sanitizeExcelCell(e.statusPegawai || ''),
                sanitizeExcelCell(e.kabKota || ''),
                sanitizeExcelCell(e.satuanKerja || ''),
                sanitizeExcelCell(e.unitKerja || ''),
                sanitizeExcelCell(e.kategoriUtama || ''),
                sanitizeExcelCell(e.urusan || ''),
                sanitizeExcelCell(formatDateToId(e.tglSkpp, false) || ''),
                sanitizeExcelCell(e.noSkpp || ''),
                sanitizeExcelCell(e.status || ''),
                sanitizeExcelCell(e.keterangan || ''),
                sanitizeExcelCell(e.operator || '')
            ]);
        });
    }
    var dataEndRow = s4Aoa.length;
    appendExcelBeritaAcaraSignature(s4Aoa, s4Merges, s4Cols, tglBaUpper);

    var ws4 = XLSX.utils.aoa_to_sheet(s4Aoa);
    ws4['!merges'] = s4Merges;
    for (var r = dataStartRow; r < dataEndRow; r++) {
        var nipRef = XLSX.utils.encode_cell({ r: r, c: 3 });
        if (ws4[nipRef]) { ws4[nipRef].t = 's'; ws4[nipRef].z = '@'; }
    }
    ws4['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 13 }, { wch: 22 }, { wch: 28 }, { wch: 14 },
        { wch: 20 }, { wch: 26 }, { wch: 30 }, { wch: 24 }, { wch: 28 },
        { wch: 13 }, { wch: 22 }, { wch: 18 }, { wch: 32 }, { wch: 20 }
    ];

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws1, 'Rekap_Bulanan_Jan_Des');
    XLSX.utils.book_append_sheet(wb, ws2, 'Matriks_Jenis_Layanan');
    XLSX.utils.book_append_sheet(wb, ws3, 'Rekap_Per_Wilayah');
    XLSX.utils.book_append_sheet(wb, ws4, 'BA_Rekonsiliasi_Data');
    XLSX.writeFile(wb, 'SIDILAGA_Rekap_Tahunan_' + annual.tahun + '.xlsx');
    showToast('Excel Rekap Tahunan ' + annual.tahun + ' (4 sheet) berhasil diunduh.', 'success');
}

function printAnnualRecap(tahun) {
    var annual = buildAnnualRecap(tahun);
    var tglBaUpper = getBeritaAcaraDateLabel(annual.tahun);
    var tglCetak = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>SIDILAGA_Rekap_Tahunan_' + escapeHtml(annual.tahun) + '</title>';
    html += '<style>';
    html += '@page { size: A4 landscape; margin: 12mm 14mm 12mm 14mm; }';
    html += '* { box-sizing: border-box; }';
    html += 'body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 0; background: #fff; }';
    html += '.kop { display: flex; align-items: center; justify-content: space-between; gap: 14px; text-align: center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 12px; font-family: "Times New Roman", Times, serif; }';
    html += '.kop h1 { font-size: 14px; margin: 0; letter-spacing: 0.4px; }';
    html += '.kop h2 { font-size: 16px; margin: 2px 0; }';
    html += '.kop p { font-size: 10.5px; margin: 1px 0 0; }';
    html += '.doc-title { text-align: center; margin-bottom: 10px; font-family: "Times New Roman", Times, serif; }';
    html += '.doc-title h3 { font-size: 13.5px; margin: 0 0 2px; text-decoration: underline; }';
    html += '.doc-title p { font-size: 11.5px; margin: 0; }';
    html += '.summary { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; justify-content: center; }';
    html += '.summary div { padding: 5px 11px; border: 1px solid #888; border-radius: 4px; font-size: 10.5px; background: #f8fafc; }';
    html += 'table { width: 100%; border-collapse: collapse; font-size: 10px; }';
    html += 'thead { display: table-header-group; } tr { page-break-inside: avoid; break-inside: avoid; }';
    html += 'th, td { border: 1px solid #444; padding: 4.5px 6px; text-align: center; }';
    html += 'th { background: #1a237e; color: #fff; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'td.left, th.left { text-align: left; }';
    html += 'tr:nth-child(even) td { background: #f8fafc; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'tr.total-row td { background: #e8eaf6 !important; font-weight: 700; color: #1a237e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += '.muted { color: #888; }';
    html += '.page-break { page-break-before: always; }';
    html += '.sub-header { border-bottom: 2px solid #1a237e; padding-bottom: 5px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: baseline; }';
    html += '.sub-header h4 { margin: 0; font-size: 12.5px; color: #1a237e; }';
    html += '.sub-header span { font-size: 10px; color: #555; }';
    html += 'table.matrix-table { font-size: 9px; }';
    html += 'table.matrix-table th, table.matrix-table td { padding: 3.5px 4px; }';
    html += '.foot-note { margin-top: 10px; font-size: 9.5px; color: #555; display: flex; justify-content: space-between; }';
    html += getOfficialSignatureCss();
    html += '.ba-sign-wrap { margin-top: 14px; font-size: 10.5px; } .ba-space { height: 40px; } .ba-bottom { margin-top: 10px; }';
    html += '</style></head><body>';

    // ===== HALAMAN 1: MATRIKS BULANAN (JANUARI S/D DESEMBER) =====
    var logosAnn = getOfficialLogoUrls();
    html += '<div class="kop">';
    html += '<img src="' + escapeHtml(logosAnn.sumut) + '" alt="Logo Pemprov Sumut" onerror="this.style.display=\'none\'" style="width:54px;height:54px;object-fit:contain;flex-shrink:0;" />';
    html += '<div style="flex:1;">';
    html += '<h1>PEMERINTAH PROVINSI SUMATERA UTARA</h1>';
    html += '<h2>DINAS PENDIDIKAN</h2>';
    html += '<p>Subbagian Keuangan — Bagian Penggajian (SIDILAGA)</p>';
    html += '<p>Jl. Teuku Cik Ditiro No. 1-D, Medan, Sumatera Utara</p>';
    html += '</div>';
    html += '<img src="' + escapeHtml(logosAnn.disdik) + '" alt="Logo Disdikprovsu" onerror="this.style.display=\'none\'" style="width:54px;height:54px;object-fit:contain;flex-shrink:0;" />';
    html += '</div>';

    html += '<div class="doc-title">';
    html += '<h3>LAPORAN REKAPITULASI LAYANAN PENGGAJIAN TAHUNAN (SIDILAGA)</h3>';
    html += '<p>Periode: <strong>Januari s/d Desember ' + escapeHtml(annual.tahun) + '</strong> &nbsp;|&nbsp; Basis: <strong>' + escapeHtml(getRekapDateBasisLabel()) + '</strong> &nbsp;|&nbsp; Per ' + escapeHtml(tglBaUpper) + '</p>';
    html += '</div>';

    html += '<div class="summary">';
    html += '<div><strong>Total Tahunan:</strong> ' + annual.totals.total + '</div>';
    html += '<div><strong>Penghentian &amp; SKPP:</strong> ' + annual.totals.skpp + '</div>';
    html += '<div><strong>Perubahan Data Gaji:</strong> ' + annual.totals.perubahan + '</div>';
    html += '<div><strong>Kekurangan &amp; Susulan:</strong> ' + annual.totals.kekurangan + '</div>';
    html += '<div><strong>Administrasi Gaji:</strong> ' + annual.totals.administrasi + '</div>';
    html += '<div><strong>Selesai:</strong> ' + annual.totals.selesai + ' (' + annual.totals.persenSelesai + '%)</div>';
    html += '</div>';

    html += '<table><thead><tr>' +
        '<th style="width:32px;">No</th>' +
        '<th class="left" style="width:140px;">Bulan</th>' +
        '<th>Total Berkas</th>' +
        '<th>Penghentian &amp; SKPP</th>' +
        '<th>Perubahan Data Gaji</th>' +
        '<th>Kekurangan &amp; Susulan</th>' +
        '<th>Administrasi Gaji</th>' +
        '<th>Selesai</th>' +
        '<th>Belum Selesai</th>' +
        '<th>Capaian (%)</th>' +
        '</tr></thead><tbody>';

    annual.months.forEach(function (m, idx) {
        var cls = m.total === 0 ? ' class="muted"' : '';
        html += '<tr' + cls + '>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td class="left"><strong>' + escapeHtml(m.namaBulan) + ' ' + escapeHtml(annual.tahun) + '</strong></td>' +
            '<td><strong>' + m.total + '</strong></td>' +
            '<td>' + m.skpp + '</td>' +
            '<td>' + m.perubahan + '</td>' +
            '<td>' + m.kekurangan + '</td>' +
            '<td>' + m.administrasi + '</td>' +
            '<td>' + m.selesai + '</td>' +
            '<td>' + m.belumSelesai + '</td>' +
            '<td>' + (m.total > 0 ? (m.persenSelesai + '%') : '-') + '</td>' +
            '</tr>';
    });

    html += '<tr class="total-row">' +
        '<td colspan="2" class="left">TOTAL TAHUN ' + escapeHtml(annual.tahun) + '</td>' +
        '<td>' + annual.totals.total + '</td>' +
        '<td>' + annual.totals.skpp + '</td>' +
        '<td>' + annual.totals.perubahan + '</td>' +
        '<td>' + annual.totals.kekurangan + '</td>' +
        '<td>' + annual.totals.administrasi + '</td>' +
        '<td>' + annual.totals.selesai + '</td>' +
        '<td>' + annual.totals.belumSelesai + '</td>' +
        '<td>' + (annual.totals.total > 0 ? (annual.totals.persenSelesai + '%') : '-') + '</td>' +
        '</tr>';
    html += '</tbody></table>';

    html += buildOfficialSignatureHtml(tglBaUpper);

    // ===== HALAMAN 2: MATRIKS SILANG JENIS LAYANAN x JAN-DES =====
    html += '<div class="page-break"></div>';
    html += '<div class="sub-header">';
    html += '<h4>LAMPIRAN — MATRIKS JUMLAH LAYANAN PENGGAJIAN PER JENIS LAYANAN (TAHUN ' + escapeHtml(annual.tahun) + ')</h4>';
    html += '<span>Dinas Pendidikan Provinsi Sumatera Utara · Periode Januari s/d Desember ' + escapeHtml(annual.tahun) + '</span>';
    html += '</div>';

    html += '<table class="matrix-table"><thead><tr>' +
        '<th style="width:26px;">No</th>' +
        '<th class="left" style="width:130px;">Kategori Utama</th>' +
        '<th class="left">Jenis Layanan</th>' +
        NAMA_BULAN_SHORT.map(function (b) { return '<th style="width:32px;">' + b + '</th>'; }).join('') +
        '<th style="width:44px;">Total</th>' +
        '</tr></thead><tbody>';

    annual.serviceMatrix.forEach(function (row, idx) {
        html += '<tr>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td class="left">' + escapeHtml(row.kategori) + '</td>' +
            '<td class="left"><strong>' + escapeHtml(row.layanan) + '</strong></td>' +
            row.counts.map(function (c) { return '<td' + (c === 0 ? ' class="muted"' : '') + '>' + c + '</td>'; }).join('') +
            '<td><strong>' + row.total + '</strong></td>' +
            '</tr>';
    });

    html += '<tr class="total-row">' +
        '<td colspan="3" class="left">TOTAL LAYANAN PER BULAN</td>' +
        annual.serviceColTotals.map(function (c) { return '<td>' + c + '</td>'; }).join('') +
        '<td>' + annual.totals.total + '</td>' +
        '</tr>';
    html += '</tbody></table>';

    html += '<div class="foot-note">' +
        '<span>Sumber Data: SIDILAGA — Subbagian Keuangan Dinas Pendidikan Provinsi Sumatera Utara</span>' +
        '<span>Dicetak pada: ' + escapeHtml(tglCetak) + '</span>' +
        '</div>';

    html += '</body></html>';
    printHtmlDocument(html, 'SIDILAGA_Rekap_Tahunan_' + annual.tahun);
}

// ============================================================
// REKAP PER KATEGORI & JENIS LAYANAN (BULANAN & TAHUNAN)
// ============================================================
function pctOf(a, b) { return b > 0 ? Math.round((a / b) * 100) : 0; }

function isEntrySelesai(e) {
    var st = String((e && e.status) || '').trim().toLowerCase();
    return st === 'selesai' || st === 'diterima';
}

function monthIndexOfEntry(e) {
    var key = String((e && e._basisSortKey) || '');
    if (key.length >= 6) {
        var mi = parseInt(key.slice(4, 6), 10) - 1;
        if (mi >= 0 && mi < 12) return mi;
    }
    var p = parseFlexibleDateParts(e && e.timestamp);
    return p ? (p.month - 1) : -1;
}

function newCounter() {
    return { counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], total: 0, selesai: 0, belum: 0 };
}

function addCounter(target, src) {
    for (var i = 0; i < 12; i++) target.counts[i] += src.counts[i];
    target.total += src.total;
    target.selesai += src.selesai;
    target.belum += src.belum;
}

function buildServiceBreakdown(entries) {
    var groupsMap = {};
    var groupOrder = [];

    function ensureService(kat, nama) {
        if (!groupsMap[kat]) {
            groupsMap[kat] = { kategori: kat, servicesMap: {}, serviceOrder: [] };
            groupOrder.push(kat);
        }
        var g = groupsMap[kat];
        if (!g.servicesMap[nama]) {
            var c = newCounter();
            c.layanan = nama;
            g.servicesMap[nama] = c;
            g.serviceOrder.push(nama);
        }
        return g.servicesMap[nama];
    }

    // Urutan baku dari katalog layanan (agar layanan tanpa data tetap tampil bernilai 0)
    var katMap = window.kategoriLayananMapGlobal || {};
    Object.keys(katMap).forEach(function (kat) {
        var arr = Array.isArray(katMap[kat]) ? katMap[kat] : [];
        arr.forEach(function (item) {
            var nama = (typeof item === 'string') ? item : (item && item.nama ? item.nama : '');
            if (nama) ensureService(kat, nama);
        });
    });

    (entries || []).forEach(function (e) {
        var kat = String(e.kategoriUtama || '').trim() || 'Lainnya';
        var nama = String(e.urusan || '').trim() || 'Lainnya';
        var s = ensureService(kat, nama);
        s.total++;
        if (isEntrySelesai(e)) s.selesai++; else s.belum++;
        var mi = monthIndexOfEntry(e);
        if (mi >= 0) s.counts[mi]++;
    });

    var grand = newCounter();
    var groups = groupOrder.map(function (kat) {
        var g = groupsMap[kat];
        var subtotal = newCounter();
        var services = g.serviceOrder.map(function (nm) {
            var s = g.servicesMap[nm];
            addCounter(subtotal, s);
            return s;
        });
        addCounter(grand, subtotal);
        return { kategori: kat, services: services, subtotal: subtotal };
    });
    return { groups: groups, grand: grand };
}

function resolveServiceScope(scope, key) {
    if (scope === 'year') {
        var annual = buildAnnualRecap(key);
        return {
            isYear: true,
            entries: annual.allEntries,
            periodLabel: 'Januari s/d Desember ' + annual.tahun,
            fileKey: 'Tahunan_' + annual.tahun,
            tglBaUpper: getBeritaAcaraDateLabel(annual.tahun)
        };
    }
    var month = monthlyRecapData.find(function (m) { return m.bulan === key; });
    if (!month) return null;
    return {
        isYear: false,
        entries: month.entries,
        periodLabel: month.label,
        fileKey: month.bulan,
        tglBaUpper: formatTanggalIndonesiaUpper(new Date())
    };
}

function exportServiceRecapExcel(scope, key) {
    if (typeof XLSX === 'undefined') { showToast('Pustaka Excel (SheetJS) belum termuat.', 'error'); return; }
    var ctx = resolveServiceScope(scope, key);
    if (!ctx) { showToast('Data periode tidak ditemukan.', 'error'); return; }
    var isYear = ctx.isYear;
    var bd = buildServiceBreakdown(ctx.entries);
    var basisTxt = getRekapDateBasisLabel().toUpperCase();
    var periodUpper = ctx.periodLabel.toUpperCase();

    function tailCols(o) {
        return [o.total, o.selesai, o.belum, pctOf(o.selesai, o.total) + '%'];
    }
    function dataCols(o) {
        return (isYear ? o.counts : []).concat(tailCols(o));
    }
    function headerTail() {
        return (isYear ? NAMA_BULAN_SHORT.map(function (b) { return b.toUpperCase(); }) : []).concat(['TOTAL', 'SELESAI', 'BELUM SELESAI', 'CAPAIAN (%)']);
    }
    function widths(prefix) {
        var w = prefix.slice();
        if (isYear) for (var i = 0; i < 12; i++) w.push({ wch: 6 });
        return w.concat([{ wch: 10 }, { wch: 10 }, { wch: 15 }, { wch: 13 }]);
    }
    function titleRows(title) {
        return [
            [title],
            ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA'],
            ['PERIODE: ' + periodUpper + ' · BASIS: ' + basisTxt + ' (PER ' + ctx.tglBaUpper + ')'],
            ['']
        ];
    }

    // ---------- Sheet 1: Per Jenis Layanan (dikelompokkan per kategori) ----------
    var cols1 = 3 + (isYear ? 12 : 0) + 4;
    var aoa1 = titleRows('REKAPITULASI LAYANAN PENGGAJIAN PER KATEGORI & JENIS LAYANAN — SIDILAGA');
    var merges1 = [0, 1, 2].map(function (r) { return { s: { r: r, c: 0 }, e: { r: r, c: cols1 - 1 } }; });
    aoa1.push(['NO', 'KATEGORI LAYANAN', 'JENIS LAYANAN'].concat(headerTail()));
    var no = 0;
    bd.groups.forEach(function (g) {
        g.services.forEach(function (s) {
            no++;
            aoa1.push([no, sanitizeExcelCell(g.kategori), sanitizeExcelCell(s.layanan)].concat(dataCols(s)));
        });
        aoa1.push(['', 'SUBTOTAL ' + sanitizeExcelCell(g.kategori.toUpperCase()), ''].concat(dataCols(g.subtotal)));
    });
    aoa1.push(['', 'TOTAL KESELURUHAN', ''].concat(dataCols(bd.grand)));
    appendExcelBeritaAcaraSignature(aoa1, merges1, cols1, ctx.tglBaUpper);
    var ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!merges'] = merges1;
    ws1['!cols'] = widths([{ wch: 5 }, { wch: 30 }, { wch: 40 }]);

    // ---------- Sheet 2: Ringkasan Per Kategori ----------
    var cols2 = 2 + (isYear ? 12 : 0) + 4;
    var aoa2 = titleRows('REKAPITULASI LAYANAN PENGGAJIAN PER KATEGORI LAYANAN — SIDILAGA');
    var merges2 = [0, 1, 2].map(function (r) { return { s: { r: r, c: 0 }, e: { r: r, c: cols2 - 1 } }; });
    aoa2.push(['NO', 'KATEGORI LAYANAN'].concat(headerTail()));
    bd.groups.forEach(function (g, i) {
        aoa2.push([i + 1, sanitizeExcelCell(g.kategori)].concat(dataCols(g.subtotal)));
    });
    aoa2.push(['', 'TOTAL KESELURUHAN'].concat(dataCols(bd.grand)));
    appendExcelBeritaAcaraSignature(aoa2, merges2, cols2, ctx.tglBaUpper);
    var ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!merges'] = merges2;
    ws2['!cols'] = widths([{ wch: 5 }, { wch: 34 }]);

    // ---------- Sheet 3: Rincian Nama Pegawai per Kategori & Jenis Layanan ----------
    var cols3 = 15;
    var aoa3 = titleRows('RINCIAN NAMA PEMOHON PER KATEGORI & JENIS LAYANAN — SIDILAGA');
    var merges3 = [0, 1, 2].map(function (r) { return { s: { r: r, c: 0 }, e: { r: r, c: cols3 - 1 } }; });
    aoa3.push(['NO', 'NAMA PEMOHON', 'NIP', 'STATUS PEGAWAI', 'KAB/KOTA', 'SATUAN KERJA', 'UNIT KERJA / SEKOLAH', 'PERIODE REKAP', 'TGL SKPP', 'NO. SKPP', 'TGL INPUT', 'STATUS', 'KETERANGAN', 'OPERATOR', 'ID REGISTRASI']);

    var entryMap = {};
    (ctx.entries || []).forEach(function (e) {
        var k = (String(e.kategoriUtama || '').trim() || 'Lainnya') + '||' + (String(e.urusan || '').trim() || 'Lainnya');
        if (!entryMap[k]) entryMap[k] = [];
        entryMap[k].push(e);
    });

    function periodeRekapLabel(e) {
        var sk = String((e && e._basisSortKey) || '');
        if (sk.length >= 6) {
            var mi = parseInt(sk.slice(4, 6), 10) - 1;
            if (mi >= 0 && mi < 12) return NAMA_BULAN_ID[mi] + ' ' + sk.slice(0, 4);
        }
        return '';
    }

    var nipRows = [];
    var grandCount = 0;
    bd.groups.forEach(function (g) {
        if (g.subtotal.total === 0) return;
        var rCat = aoa3.length;
        aoa3.push(['KATEGORI: ' + g.kategori.toUpperCase() + ' (' + g.subtotal.total + ' berkas · selesai ' + g.subtotal.selesai + ' · belum ' + g.subtotal.belum + ')']);
        merges3.push({ s: { r: rCat, c: 0 }, e: { r: rCat, c: cols3 - 1 } });

        g.services.forEach(function (s) {
            var list = entryMap[g.kategori + '||' + s.layanan] || [];
            if (list.length === 0) return;
            list.sort(function (a, b) {
                var ka = String(a._basisSortKey || '');
                var kb = String(b._basisSortKey || '');
                if (ka !== kb) return ka.localeCompare(kb);
                return String(a.namaPemohon || '').localeCompare(String(b.namaPemohon || ''));
            });
            var rSvc = aoa3.length;
            aoa3.push(['Jenis Layanan: ' + s.layanan + ' (' + list.length + ' berkas · selesai ' + s.selesai + ' · belum ' + s.belum + ')']);
            merges3.push({ s: { r: rSvc, c: 0 }, e: { r: rSvc, c: cols3 - 1 } });

            list.forEach(function (e, i) {
                nipRows.push(aoa3.length);
                aoa3.push([
                    i + 1,
                    sanitizeExcelCell(e.namaPemohon || ''),
                    String(e.nip || ''),
                    sanitizeExcelCell(e.statusPegawai || ''),
                    sanitizeExcelCell(e.kabKota || ''),
                    sanitizeExcelCell(e.satuanKerja || ''),
                    sanitizeExcelCell(e.unitKerja || ''),
                    periodeRekapLabel(e),
                    sanitizeExcelCell(e._tglSkppDisplay && e._tglSkppDisplay !== '-' ? e._tglSkppDisplay : ''),
                    sanitizeExcelCell(e.noSkpp || ''),
                    sanitizeExcelCell(formatDateToId(e.timestamp, false) || ''),
                    sanitizeExcelCell(e.status || ''),
                    sanitizeExcelCell(e.keterangan || ''),
                    sanitizeExcelCell(e.operator || ''),
                    sanitizeExcelCell(e.id || '')
                ]);
            });
            grandCount += list.length;
        });
    });
    if (grandCount === 0) {
        aoa3.push(['', 'Belum ada berkas pada periode ini']);
    }
    aoa3.push(['', 'TOTAL BERKAS: ' + grandCount]);
    appendExcelBeritaAcaraSignature(aoa3, merges3, cols3, ctx.tglBaUpper);
    var ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!merges'] = merges3;
    nipRows.forEach(function (r) {
        var ref = XLSX.utils.encode_cell({ r: r, c: 2 });
        if (ws3[ref]) { ws3[ref].t = 's'; ws3[ref].z = '@'; }
    });
    ws3['!cols'] = [
        { wch: 5 }, { wch: 30 }, { wch: 22 }, { wch: 14 }, { wch: 20 }, { wch: 26 }, { wch: 32 },
        { wch: 17 }, { wch: 12 }, { wch: 22 }, { wch: 12 }, { wch: 20 }, { wch: 32 }, { wch: 22 }, { wch: 20 }
    ];

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws1, isYear ? 'Layanan_Jan_Des' : 'Per_Jenis_Layanan');
    XLSX.utils.book_append_sheet(wb, ws2, isYear ? 'Kategori_Jan_Des' : 'Per_Kategori');
    XLSX.utils.book_append_sheet(wb, ws3, 'Rincian_Nama');
    XLSX.writeFile(wb, 'SIDILAGA_Rekap_Per_Layanan_' + ctx.fileKey + '.xlsx');
    showToast('Excel Rekap Per Kategori & Jenis Layanan (' + ctx.periodLabel + ') berhasil diunduh.', 'success');
}

function printServiceRecap(scope, key) {
    var ctx = resolveServiceScope(scope, key);
    if (!ctx) { showToast('Data periode tidak ditemukan.', 'error'); return; }
    var isYear = ctx.isYear;
    var bd = buildServiceBreakdown(ctx.entries);
    var tglCetak = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    function cells(o, bold) {
        var out = '';
        if (isYear) {
            o.counts.forEach(function (c) { out += '<td' + (c === 0 && !bold ? ' class="muted"' : '') + '>' + c + '</td>'; });
        }
        out += '<td><strong>' + o.total + '</strong></td><td>' + o.selesai + '</td><td>' + o.belum + '</td><td>' + (o.total > 0 ? pctOf(o.selesai, o.total) + '%' : '-') + '</td>';
        return out;
    }

    function periodeRekapLabel(e) {
        var sk = String((e && e._basisSortKey) || '');
        if (sk.length >= 6) {
            var mi = parseInt(sk.slice(4, 6), 10) - 1;
            if (mi >= 0 && mi < 12) return NAMA_BULAN_ID[mi] + ' ' + sk.slice(0, 4);
        }
        return '-';
    }

    function statusColor(st) {
        var s = String(st || '').trim();
        if (s === 'Selesai' || s === 'Diterima') return '#1b5e20';
        if (s === 'Revisi (TMS)' || s === 'Ditolak') return '#b71c1c';
        if (s === 'Diproses SIMGAJI') return '#01579b';
        return '#e65100';
    }

    var entryMap = {};
    (ctx.entries || []).forEach(function (e) {
        var k = (String(e.kategoriUtama || '').trim() || 'Lainnya') + '||' + (String(e.urusan || '').trim() || 'Lainnya');
        if (!entryMap[k]) entryMap[k] = [];
        entryMap[k].push(e);
    });

    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>SIDILAGA_Rekap_Per_Layanan_' + escapeHtml(ctx.fileKey) + '</title><style>';
    html += '@page { size: A4 landscape; margin: 11mm 12mm; }';
    html += '* { box-sizing: border-box; }';
    html += 'body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; background: #fff; }';
    html += '.kop { display: flex; align-items: center; justify-content: space-between; gap: 14px; text-align: center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 12px; font-family: "Times New Roman", Times, serif; }';
    html += '.kop h1 { font-size: 14px; margin: 0; letter-spacing: 0.4px; } .kop h2 { font-size: 16px; margin: 2px 0; } .kop p { font-size: 10.5px; margin: 1px 0 0; }';
    html += '.doc-title { text-align: center; margin-bottom: 10px; font-family: "Times New Roman", Times, serif; }';
    html += '.doc-title h3 { font-size: 13.5px; margin: 0 0 2px; text-decoration: underline; } .doc-title p { font-size: 11px; margin: 0; }';
    html += 'table { width: 100%; border-collapse: collapse; font-size: ' + (isYear ? '9px' : '10px') + '; }';
    html += 'thead { display: table-header-group; }';
    html += 'th, td { border: 1px solid #444; padding: ' + (isYear ? '3.5px 4px' : '4.5px 6px') + '; text-align: center; vertical-align: top; }';
    html += 'th { background: #1a237e; color: #fff; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'td.left, th.left { text-align: left; } td.indent { padding-left: 16px; }';
    html += 'tr { page-break-inside: avoid; break-inside: avoid; }';
    html += 'tr.cat-row td { background: #e8eaf6; font-weight: 700; color: #1a237e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'tr.svc-row td { background: #f4f6fb; font-weight: 700; color: #283593; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'tr.grand-row td { background: #c5cae9; font-weight: 800; color: #1a237e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += '.muted { color: #999; }';
    html += '.page-break { page-break-before: always; break-before: page; }';
    html += 'table.rincian-tbl { font-size: 8.5px; table-layout: fixed; word-wrap: break-word; overflow-wrap: break-word; }';
    html += 'table.rincian-tbl th, table.rincian-tbl td { padding: 3.5px 4.5px; }';
    html += '.sub-meta { font-size: 7.8px; color: #444; margin-top: 1px; line-height: 1.25; }';
    html += '.nip-mono { font-family: "Courier New", Courier, monospace; font-size: 8px; color: #222; }';
    html += '.foot-note { margin-top: 8px; font-size: 9px; color: #555; display: flex; justify-content: space-between; }';
    html += getOfficialSignatureCss();
    html += '.ba-sign-wrap { margin-top: 14px; font-size: 10.5px; } .ba-space { height: 40px; } .ba-bottom { margin-top: 10px; }';
    html += '</style></head><body>';

    // ================= HALAMAN 1: REKAPITULASI PER KATEGORI & JENIS LAYANAN =================
    var logosSvc = getOfficialLogoUrls();
    html += '<div class="kop"><img src="' + escapeHtml(logosSvc.sumut) + '" alt="Logo Pemprov Sumut" onerror="this.style.display=\'none\'" style="width:54px;height:54px;object-fit:contain;flex-shrink:0;" />';
    html += '<div style="flex:1;"><h1>PEMERINTAH PROVINSI SUMATERA UTARA</h1><h2>DINAS PENDIDIKAN</h2><p>Subbagian Keuangan — Bagian Penggajian (SIDILAGA)</p><p>Jl. Teuku Cik Ditiro No. 1-D, Medan, Sumatera Utara</p></div>';
    html += '<img src="' + escapeHtml(logosSvc.disdik) + '" alt="Logo Disdikprovsu" onerror="this.style.display=\'none\'" style="width:54px;height:54px;object-fit:contain;flex-shrink:0;" /></div>';

    html += '<div class="doc-title"><h3>LAPORAN REKAPITULASI LAYANAN PENGGAJIAN PER KATEGORI &amp; JENIS LAYANAN</h3>';
    html += '<p>Periode: <strong>' + escapeHtml(ctx.periodLabel) + '</strong> &nbsp;|&nbsp; Basis: <strong>' + escapeHtml(getRekapDateBasisLabel()) + '</strong></p></div>';

    html += '<table><thead><tr><th style="width:30px;">No</th><th class="left">Kategori / Jenis Layanan</th>';
    if (isYear) NAMA_BULAN_SHORT.forEach(function (b) { html += '<th style="width:30px;">' + b + '</th>'; });
    html += '<th>Total</th><th>Selesai</th><th>Belum</th><th>%</th></tr></thead><tbody>';

    bd.groups.forEach(function (g) {
        html += '<tr class="cat-row"><td></td><td class="left">' + escapeHtml(g.kategori) + '</td>' + cells(g.subtotal, true) + '</tr>';
        g.services.forEach(function (s, i) {
            html += '<tr' + (s.total === 0 ? ' class="muted"' : '') + '><td>' + (i + 1) + '</td><td class="left indent">' + escapeHtml(s.layanan) + '</td>' + cells(s, false) + '</tr>';
        });
    });
    html += '<tr class="grand-row"><td></td><td class="left">TOTAL KESELURUHAN</td>' + cells(bd.grand, true) + '</tr>';
    html += '</tbody></table>';
    html += '<div class="foot-note"><span>Sumber Data: SIDILAGA — Subbagian Keuangan Dinas Pendidikan Provinsi Sumatera Utara</span><span>Dicetak pada: ' + escapeHtml(tglCetak) + '</span></div>';
    html += buildOfficialSignatureHtml(ctx.tglBaUpper);

    // ================= HALAMAN 2 DST.: LAMPIRAN DAFTAR RINCIAN NAMA PEMOHON =================
    html += '<div class="page-break"></div>';
    html += '<div class="doc-title" style="margin-bottom:8px;">';
    html += '<h3>LAMPIRAN: DAFTAR RINCIAN NAMA PEMOHON PER KATEGORI &amp; JENIS LAYANAN</h3>';
    html += '<p>Periode: <strong>' + escapeHtml(ctx.periodLabel) + '</strong> &nbsp;|&nbsp; Basis: <strong>' + escapeHtml(getRekapDateBasisLabel()) + '</strong> &nbsp;|&nbsp; Total: <strong>' + bd.grand.total + ' berkas</strong></p>';
    html += '</div>';

    html += '<table class="rincian-tbl"><thead><tr>' +
        '<th style="width:28px;">No</th>' +
        '<th class="left" style="width:19%;">Nama Pemohon / NIP</th>' +
        '<th style="width:6%;">Pegawai</th>' +
        '<th class="left" style="width:20%;">Unit Kerja / Wilayah</th>' +
        '<th style="width:11%;">Periode / Tgl SKPP</th>' +
        '<th class="left" style="width:11%;">No. SKPP</th>' +
        '<th style="width:10%;">Status</th>' +
        '<th class="left" style="width:20%;">Keterangan</th>' +
        '</tr></thead><tbody>';

    var grandCount = 0;
    bd.groups.forEach(function (g) {
        if (g.subtotal.total === 0) return;
        html += '<tr class="cat-row"><td colspan="8" class="left">KATEGORI: ' + escapeHtml(g.kategori.toUpperCase()) +
            ' &nbsp;(' + g.subtotal.total + ' berkas &middot; Selesai: ' + g.subtotal.selesai + ' &middot; Belum: ' + g.subtotal.belum + ')</td></tr>';

        g.services.forEach(function (s) {
            var list = (entryMap[g.kategori + '||' + s.layanan] || []).slice();
            if (list.length === 0) return;
            list.sort(function (a, b) {
                var ka = String(a._basisSortKey || '');
                var kb = String(b._basisSortKey || '');
                if (ka !== kb) return ka.localeCompare(kb);
                return String(a.namaPemohon || '').localeCompare(String(b.namaPemohon || ''));
            });

            html += '<tr class="svc-row"><td colspan="8" class="left" style="padding-left:10px;">Jenis Layanan: ' +
                escapeHtml(s.layanan) + ' &nbsp;(' + list.length + ' berkas &middot; Selesai: ' + s.selesai + ' &middot; Belum: ' + s.belum + ')</td></tr>';

            list.forEach(function (e, i) {
                var tglSkppTxt = (e._tglSkppDisplay && e._tglSkppDisplay !== '-') ? e._tglSkppDisplay : '';
                var tglInputTxt = formatDateToId(e.timestamp, false) || '';
                var periodeMeta = periodeRekapLabel(e);
                var subDateTxt = tglSkppTxt
                    ? ('SKPP: ' + tglSkppTxt)
                    : (tglInputTxt ? ('Input: ' + tglInputTxt) : '');
                var wilayahSub = [e.kabKota || '', e.satuanKerja || ''].filter(Boolean).join(' · ');

                html += '<tr>' +
                    '<td>' + (i + 1) + '</td>' +
                    '<td class="left"><strong>' + escapeHtml(e.namaPemohon || '-') + '</strong>' +
                    (e.nip ? '<div class="sub-meta nip-mono">NIP. ' + escapeHtml(e.nip) + '</div>' : '') + '</td>' +
                    '<td>' + escapeHtml(e.statusPegawai || '-') + '</td>' +
                    '<td class="left">' + escapeHtml(e.unitKerja || '-') +
                    (wilayahSub ? '<div class="sub-meta">' + escapeHtml(wilayahSub) + '</div>' : '') + '</td>' +
                    '<td>' + escapeHtml(periodeMeta) +
                    (subDateTxt ? '<div class="sub-meta">' + escapeHtml(subDateTxt) + '</div>' : '') + '</td>' +
                    '<td class="left">' + escapeHtml(e.noSkpp || '-') + '</td>' +
                    '<td style="font-weight:700;color:' + statusColor(e.status) + ';">' + escapeHtml(e.status || '-') + '</td>' +
                    '<td class="left">' + escapeHtml(e.keterangan || '-') + '</td>' +
                    '</tr>';
            });
            grandCount += list.length;
        });
    });

    if (grandCount === 0) {
        html += '<tr><td colspan="8" class="muted" style="padding:12px;">Belum ada berkas layanan pada periode ini.</td></tr>';
    }
    html += '<tr class="grand-row"><td colspan="8" class="left">TOTAL KESELURUHAN RINCIAN: ' + grandCount + ' BERKAS</td></tr>';
    html += '</tbody></table>';
    html += '<div class="foot-note"><span>Lampiran Rincian Nama — SIDILAGA Subbagian Keuangan Disdikprovsu</span><span>Dicetak pada: ' + escapeHtml(tglCetak) + '</span></div>';
    html += buildOfficialSignatureHtml(ctx.tglBaUpper);
    html += '</body></html>';
    printHtmlDocument(html, 'SIDILAGA_Rekap_Per_Layanan_' + ctx.fileKey);
}

function exportMonthExcel(bulan) {
    var month = monthlyRecapData.find(function (m) { return m.bulan === bulan; });
    if (!month) { showToast('Data bulan tidak ditemukan.', 'error'); return; }
    if (typeof XLSX === 'undefined') { showToast('Pustaka Excel (SheetJS) belum termuat.', 'error'); return; }

    var tglBaUpper = formatTanggalIndonesiaUpper(new Date());

    // Sheet 1: Ringkasan
    var summaryAoa = [
        ['REKAPITULASI LAYANAN GAJI BULANAN — SIDILAGA'],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA'],
        ['PERIODE: ' + String(month.label || '').toUpperCase() + ' · BASIS: ' + getRekapDateBasisLabel().toUpperCase()],
        [''],
        ['Kategori / Indikator', 'Jumlah'],
        ['Total Permohonan', month.total || 0],
        ['Penghentian Gaji & SKPP', month.skpp || 0],
        ['Perubahan Data Gaji', month.perubahan || 0],
        ['Kekurangan & Gaji Susulan', month.kekurangan || 0],
        ['Administrasi Gaji', month.administrasi || 0],
        ['Berkas Selesai', month.selesai || 0]
    ];
    var wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
    wsSummary['!cols'] = [{ wch: 36 }, { wch: 18 }];

    // Sheet 2: Rincian Berkas + Blok Pengesahan Berita Acara
    var dCols = 16;
    var detailAoa = [
        ['LAPORAN PEMUTAKHIRAN DATA KEPEGAWAIAN'],
        ['DINAS PENDIDIKAN PROVINSI SUMATERA UTARA'],
        ['PERIODE ' + String(month.label || '').toUpperCase() + ' (PER ' + tglBaUpper + ')'],
        [''],
        ['NO', 'ID_Registrasi', 'Tanggal', 'NIP', 'Nama_Pegawai', 'Status_Pegawai', 'Kab_Kota', 'Satuan_Kerja', 'Unit_Kerja', 'Kategori_Utama', 'Jenis_Layanan', 'Tgl_SKPP', 'No_SKPP', 'Status', 'Keterangan', 'Operator']
    ];
    var detailMerges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: dCols - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: dCols - 1 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: dCols - 1 } }
    ];
    var dataStart = 5;
    month.entries.forEach(function (e, idx) {
        detailAoa.push([
            idx + 1,
            sanitizeExcelCell(e.id || ''),
            sanitizeExcelCell(formatDateToId(e.timestamp, false) || ''),
            String(e.nip || ''),
            sanitizeExcelCell(e.namaPemohon || ''),
            sanitizeExcelCell(e.statusPegawai || ''),
            sanitizeExcelCell(e.kabKota || ''),
            sanitizeExcelCell(e.satuanKerja || ''),
            sanitizeExcelCell(e.unitKerja || ''),
            sanitizeExcelCell(e.kategoriUtama || ''),
            sanitizeExcelCell(e.urusan || ''),
            sanitizeExcelCell(formatDateToId(e.tglSkpp, false) || ''),
            sanitizeExcelCell(e.noSkpp || ''),
            sanitizeExcelCell(e.status || ''),
            sanitizeExcelCell(e.keterangan || ''),
            sanitizeExcelCell(e.operator || '')
        ]);
    });
    var dataEnd = detailAoa.length;
    appendExcelBeritaAcaraSignature(detailAoa, detailMerges, dCols, tglBaUpper);
    var wsDetail = XLSX.utils.aoa_to_sheet(detailAoa);
    wsDetail['!merges'] = detailMerges;
    for (var r = dataStart; r < dataEnd; r++) {
        var nipRef = XLSX.utils.encode_cell({ r: r, c: 3 });
        if (wsDetail[nipRef]) { wsDetail[nipRef].t = 's'; wsDetail[nipRef].z = '@'; }
    }
    wsDetail['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 14 }, { wch: 22 }, { wch: 28 }, { wch: 14 },
        { wch: 22 }, { wch: 26 }, { wch: 30 }, { wch: 24 }, { wch: 28 },
        { wch: 14 }, { wch: 24 }, { wch: 20 }, { wch: 32 }, { wch: 22 }
    ];

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian_Berkas');
    XLSX.writeFile(wb, 'SIDILAGA_Rekap_' + month.bulan + '.xlsx');
    showToast('Excel Rekap ' + month.label + ' berhasil diunduh.', 'success');
}

function printMonthRecap(bulan) {
    var month = monthlyRecapData.find(function (m) { return m.bulan === bulan; });
    if (!month) { showToast('Data bulan tidak ditemukan.', 'error'); return; }

    var tglBaUpper = formatTanggalIndonesiaUpper(new Date());

    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>SIDILAGA_Rekap_' + escapeHtml(month.bulan) + '</title>';
    html += '<style>';
    html += '@page { size: A4 landscape; margin: 12mm 14mm 12mm 14mm; }';
    html += 'body { font-family: "Times New Roman", Times, serif; padding: 0; margin: 0; color: #111; background: #fff; }';
    html += '.kop { text-align: center; border-bottom: 3px double #000; padding-bottom: 10px; margin-bottom: 14px; }';
    html += '.kop h1 { font-size: 14px; margin: 0; letter-spacing: 0.5px; }';
    html += '.kop h2 { font-size: 16px; margin: 2px 0; }';
    html += '.kop p { font-size: 10.5px; margin: 2px 0 0; }';
    html += '.doc-title { text-align: center; margin-bottom: 12px; }';
    html += '.doc-title h3 { font-size: 13.5px; margin: 0 0 3px; text-decoration: underline; }';
    html += '.doc-title p { font-size: 11.5px; margin: 0; }';
    html += '.summary { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; justify-content: center; font-family: Arial, sans-serif; }';
    html += '.summary div { padding: 5px 10px; border: 1px solid #888; border-radius: 4px; font-size: 10.5px; }';
    html += 'table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 9.5px; }';
    html += 'thead { display: table-header-group; } tr { page-break-inside: avoid; break-inside: avoid; }';
    html += 'th, td { border: 1px solid #444; padding: 4.5px 6px; text-align: left; }';
    html += 'th { background: #1a237e; color: #fff; font-weight: 600; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += 'tr:nth-child(even) td { background: #f8f9fa; -webkit-print-color-adjust: exact; print-color-adjust: exact; }';
    html += getOfficialSignatureCss();
    html += '</style></head><body>';
    var logosMo = getOfficialLogoUrls();
    html += '<div class="kop" style="display:flex;align-items:center;justify-content:space-between;gap:14px;text-align:center;">';
    html += '<img src="' + escapeHtml(logosMo.sumut) + '" alt="Logo Pemprov Sumut" onerror="this.style.display=\'none\'" style="width:56px;height:56px;object-fit:contain;flex-shrink:0;" />';
    html += '<div style="flex:1;">';
    html += '<h1>PEMERINTAH PROVINSI SUMATERA UTARA</h1>';
    html += '<h2>DINAS PENDIDIKAN</h2>';
    html += '<p>Subbagian Keuangan — Bagian Penggajian (SIDILAGA)</p>';
    html += '<p>Jl. Teuku Cik Ditiro No. 1-D, Medan, Sumatera Utara</p>';
    html += '</div>';
    html += '<img src="' + escapeHtml(logosMo.disdik) + '" alt="Logo Disdikprovsu" onerror="this.style.display=\'none\'" style="width:56px;height:56px;object-fit:contain;flex-shrink:0;" />';
    html += '</div>';
    html += '<div class="doc-title">';
    html += '<h3>LAPORAN REKAPITULASI LAYANAN GAJI (SIDILAGA)</h3>';
    html += '<p>Periode: <strong>' + escapeHtml(month.label) + '</strong> &nbsp;|&nbsp; Basis: <strong>' + escapeHtml(getRekapDateBasisLabel()) + '</strong></p>';
    html += '</div>';
    html += '<div class="summary">';
    html += '<div><strong>Total:</strong> ' + month.total + '</div>';
    html += '<div><strong>Penghentian &amp; SKPP:</strong> ' + (month.skpp || 0) + '</div>';
    html += '<div><strong>Perubahan Data Gaji:</strong> ' + (month.perubahan || 0) + '</div>';
    html += '<div><strong>Kekurangan &amp; Susulan:</strong> ' + (month.kekurangan || 0) + '</div>';
    html += '<div><strong>Administrasi Gaji:</strong> ' + (month.administrasi || 0) + '</div>';
    html += '<div><strong>Selesai:</strong> ' + (month.selesai || 0) + '</div>';
    html += '</div>';
    html += '<table><thead><tr><th>No</th><th>Nama Pemohon</th><th>NIP</th><th>Kab/Kota</th><th>Satuan Kerja</th><th>Unit Kerja</th><th>Layanan</th><th>Tgl SKPP</th><th>No. SKPP</th><th>Status</th><th>Tgl Input</th></tr></thead><tbody>';
    month.entries.forEach(function (e, i) {
        html += '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(e.namaPemohon) + '</td><td>' + escapeHtml(e.nip) + '</td>';
        html += '<td>' + escapeHtml(e.kabKota) + '</td><td>' + escapeHtml(e.satuanKerja) + '</td><td>' + escapeHtml(e.unitKerja) + '</td>';
        html += '<td>' + escapeHtml(e.urusan) + '</td><td>' + escapeHtml(e._tglSkppDisplay || e.tglSkpp || '-') + '</td><td>' + escapeHtml(e.noSkpp || '-') + '</td><td>' + escapeHtml(e.status || '-') + '</td><td>' + escapeHtml(e.timestamp || '-') + '</td></tr>';
    });
    html += '</tbody></table>';
    html += buildOfficialSignatureHtml(tglBaUpper);
    html += '</body></html>';
    printHtmlDocument(html, 'SIDILAGA_Rekap_' + month.bulan);
}

