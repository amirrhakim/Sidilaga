// ============================================================
// DASHBOARD
// ============================================================
function onDashboardTahunChange() {
    refreshDashboard(false);
}

function refreshDashboard(forceRefresh) {
    var sel = document.getElementById('dashFilterTahun');
    var tahun = sel ? String(sel.value || '') : '';
    var cacheKey = tahun || '__ALL__';
    var cached = CLIENT_CACHE.dashboard[cacheKey];

    if (!forceRefresh && cached && isCacheFresh(cached.at)) {
        renderDashboard(cached.data);
        return;
    }

    showLoading();
    google.script.run
        .withSuccessHandler(function (s) {
            hideLoading();
            if (handleUnauthorized(s)) return;
            if (s && s.status === 'error') { showToast(s.message, 'error'); return; }
            var stats = s || {};
            CLIENT_CACHE.dashboard[cacheKey] = { data: stats, at: Date.now() };
            renderDashboard(stats);
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
        .getDashboardStats(SESSION.token, tahun);
}

function syncDashboardYearFilter(stats) {
    var sel = document.getElementById('dashFilterTahun');
    if (!sel) return;
    var years = Array.isArray(stats.availableYears) ? stats.availableYears : [String(new Date().getFullYear())];
    var currentVal = sel.value;
    var curYear = String(new Date().getFullYear());
    sel.innerHTML = '<option value="">Semua Tahun</option>' + years.map(function (y) {
        return '<option value="' + escapeHtml(y) + '">' + escapeHtml(y) + (y === curYear ? ' (Berjalan)' : '') + '</option>';
    }).join('');
    if (currentVal && years.indexOf(currentVal) !== -1) {
        sel.value = currentVal;
    }
}

function renderTrendBulananChart(stats) {
    var box = document.getElementById('trendBulananChart');
    var titleEl = document.getElementById('trendChartTitle');
    var subEl = document.getElementById('trendChartSub');
    if (!box) return;

    var trend = Array.isArray(stats.trendBulanan) && stats.trendBulanan.length === 12
        ? stats.trendBulanan
        : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var trendYear = stats.trendYear || String(new Date().getFullYear());
    var sumYear = trend.reduce(function (acc, n) { return acc + (Number(n) || 0); }, 0);
    var maxVal = Math.max.apply(null, trend.concat([1]));

    if (titleEl) titleEl.textContent = '📈 Tren Layanan Bulanan Tahun ' + trendYear + ' (Januari s/d Desember)';
    if (subEl) subEl.textContent = 'Total ' + sumYear.toLocaleString('id-ID') + ' berkas pada tahun ' + trendYear + ' (prioritas Tanggal SKPP)';

    box.innerHTML = '<div class="trend-bars">' + trend.map(function (val, idx) {
        var n = Number(val) || 0;
        var pct = n > 0 ? Math.max(Math.round((n / maxVal) * 100), 6) : 0;
        return '<div class="trend-bar-col" title="' + escapeHtml(NAMA_BULAN_ID[idx] + ' ' + trendYear + ': ' + n + ' berkas') + '">' +
            '<div class="trend-bar-val' + (n === 0 ? ' zero' : '') + '">' + n + '</div>' +
            '<div class="trend-bar-track"><div class="trend-bar-fill" style="height:' + pct + '%;"></div></div>' +
            '<div class="trend-bar-lbl">' + escapeHtml(NAMA_BULAN_SHORT[idx]) + '</div>' +
            '</div>';
    }).join('') + '</div>';
}

function renderDashboard(stats) {
    lastDashboardStats = stats;
    syncDashboardYearFilter(stats);
    var kat = stats.byKategori || {};
    var st = stats.byStatus || {};
    animateValue('stat-total', stats.totalKeseluruhan || 0);
    animateValue('stat-skpp', kat['Penghentian Gaji & SKPP'] || 0);
    animateValue('stat-perubahan', kat['Perubahan Data Gaji'] || 0);
    animateValue('stat-kekurangan', kat['Kekurangan & Gaji Susulan'] || 0);
    animateValue('stat-administrasi', kat['Administrasi Gaji'] || 0);
    animateValue('stat-selesai', st['Selesai'] || 0);
    renderSlaBanner(stats.slaSummary || {});
    renderStsBanner(stats.stsSummary || {});
    renderDashboardMetaStrip(stats);
    renderTrendBulananChart(stats);
    renderDonutChart(stats);
    renderJenisLayananChart(stats);
    renderWilayahTable(stats);
}

function renderStsBanner(sts) {
    var banner = document.getElementById('stsAlertBanner');
    var text = document.getElementById('stsAlertText');
    if (!banner || !text) return;
    var belum = sts.belumSetor || 0;
    if (belum === 0) {
        banner.classList.remove('show');
        return;
    }
    var nomStr = sts.totalNominalBelumSetor ? (' (Total: ' + formatRupiah(sts.totalNominalBelumSetor) + ')') : '';
    text.innerHTML = 'Pengawasan Audit STS: Terdapat <strong style="color:#c62828;">' + belum + ' berkas kelebihan bayar gaji</strong>' + escapeHtml(nomStr) + ' yang belum disetor ke Kas Daerah.';
    banner.classList.add('show');
}

function renderDashboardMetaStrip(stats) {
    var strip = document.getElementById('dashboardMetaStrip');
    if (!strip) return;
    var sp = stats.byStatusPegawai || {};
    var sts = stats.stsSummary || {};
    strip.innerHTML =
        '<div class="dash-meta-pill"><span class="pegawai-badge pns" style="margin:0;">PNS</span> <strong>' + (sp.PNS || 0).toLocaleString('id-ID') + '</strong> berkas</div>' +
        '<div class="dash-meta-pill"><span class="pegawai-badge pppk" style="margin:0;">PPPK</span> <strong>' + (sp.PPPK || 0).toLocaleString('id-ID') + '</strong> berkas</div>' +
        '<div class="dash-meta-pill"><span class="material-icons-round" style="font-size:16px;color:#e65100;">account_balance_wallet</span> STS Belum Setor: <strong style="color:#c62828;">' + (sts.belumSetor || 0) + '</strong>' + (sts.totalNominalBelumSetor ? ' (' + escapeHtml(formatRupiah(sts.totalNominalBelumSetor)) + ')' : '') + '</div>' +
        '<div class="dash-meta-pill"><span class="material-icons-round" style="font-size:16px;color:#2e7d32;">verified</span> STS Lunas: <strong style="color:#2e7d32;">' + (sts.sudahSetor || 0) + '</strong></div>';
}

function goToStsFiles() {
    var stsChip = document.querySelector('#quickStatusChips .quick-chip[data-status="STS_OVERPAY"]');
    if (stsChip) {
        activeQuickStatus = 'STS_OVERPAY';
        document.querySelectorAll('#quickStatusChips .quick-chip').forEach(function (c) { c.classList.remove('active'); });
        stsChip.classList.add('active');
    }
    if (document.getElementById('filterSla')) document.getElementById('filterSla').value = '';
    navigateTo('data');
}

function renderSlaBanner(sla) {
    var banner = document.getElementById('slaAlertBanner');
    var text = document.getElementById('slaAlertText');
    var icon = document.getElementById('slaAlertIcon');
    if (!banner || !text) return;
    var kritis = sla.kritis || 0;
    var peringatan = sla.peringatan || 0;
    if (kritis === 0 && peringatan === 0) {
        banner.classList.remove('show');
        return;
    }
    var parts = [];
    if (kritis > 0) parts.push('<strong style="color:#c62828;">' + kritis + ' berkas kritis (&gt; 5 hari kerja)</strong>');
    if (peringatan > 0) parts.push('<strong style="color:#e65100;">' + peringatan + ' berkas peringatan (4–5 hari kerja)</strong>');
    text.innerHTML = 'Peringatan SLA: Terdapat ' + parts.join(' dan ') + ' yang masih menunggu penyelesaian.';
    banner.classList.toggle('warning-only', kritis === 0);
    if (icon) icon.style.color = kritis > 0 ? '#c62828' : '#e65100';
    banner.classList.add('show');
}

function goToOverdueFiles() {
    var slaChip = document.querySelector('#quickStatusChips .quick-chip[data-status="SLA_OVERDUE"]');
    if (slaChip) {
        activeQuickStatus = 'SLA_OVERDUE';
        document.querySelectorAll('#quickStatusChips .quick-chip').forEach(function (c) { c.classList.remove('active'); });
        slaChip.classList.add('active');
    }
    var slaSel = document.getElementById('filterSla');
    if (slaSel) slaSel.value = 'overdue';
    navigateTo('data');
}

function animateValue(id, target) {
    var el = document.getElementById(id);
    if (!el) return;
    var start = parseInt(String(el.textContent || '').replace(/\D/g, ''), 10) || 0;
    var dur = 800, startT = performance.now();
    function upd(t) {
        var p = Math.min((t - startT) / dur, 1);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(start + (target - start) * e).toLocaleString('id-ID');
        if (p < 1) requestAnimationFrame(upd);
    }
    requestAnimationFrame(upd);
}

function renderJenisLayananChart(stats) {
    var c = document.getElementById('jenisLayananChart');
    if (!c) return;
    var entries = Object.entries(stats.byJenisLayanan || {}).sort(function (a, b) { return b[1] - a[1]; });
    if (entries.length === 0) {
        c.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:32px;font-size:13px;">Belum ada data jenis layanan</div>';
        return;
    }
    var maxVal = Math.max(entries[0][1], 1);
    c.innerHTML = entries.map(function (e) {
        var pct = Math.max((e[1] / maxVal) * 100, 3);
        return '<div class="bar-item" style="gap:10px;">' +
            '<span class="bar-label" style="min-width:155px;max-width:175px;" title="' + escapeHtml(e[0]) + '">' + escapeHtml(e[0]) + '</span>' +
            '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:var(--gradient-1);"></div></div>' +
            '<span class="bar-value">' + Number(e[1]).toLocaleString('id-ID') + '</span>' +
            '</div>';
    }).join('');
}

function renderDonutChart(stats) {
    var c = document.getElementById('donutChart');
    var total = stats.totalKeseluruhan || 1;
    var kat = stats.byKategori || {};
    var segs = [
        { label: 'Penghentian & SKPP', value: kat['Penghentian Gaji & SKPP'] || 0, color: '#e65100' },
        { label: 'Perubahan Data Gaji', value: kat['Perubahan Data Gaji'] || 0, color: '#1a237e' },
        { label: 'Kekurangan & Susulan', value: kat['Kekurangan & Gaji Susulan'] || 0, color: '#2e7d32' },
        { label: 'Administrasi Gaji', value: kat['Administrasi Gaji'] || 0, color: '#6a1b9a' }
    ];
    if ((kat['Lainnya'] || 0) > 0) {
        segs.push({ label: 'Lainnya', value: kat['Lainnya'], color: '#64748b' });
    }
    var r = 70, circ = 2 * Math.PI * r, off = 0;
    var paths = segs.map(function (s) {
        var dl = (s.value / total) * circ, dg = circ - dl;
        var h = '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="20" stroke-dasharray="' + dl + ' ' + dg + '" stroke-dashoffset="-' + off + '" style="transition:stroke-dasharray 1s ease,stroke-dashoffset 1s ease;" />';
        off += dl; return h;
    }).join('');
    c.innerHTML = '<svg class="donut-svg" viewBox="0 0 180 180"><circle cx="90" cy="90" r="' + r + '" fill="none" stroke="rgba(0,0,0,0.06)" stroke-width="20" />' + paths + '<text x="90" y="85" text-anchor="middle" class="donut-center-text">' + Number(stats.totalKeseluruhan || 0).toLocaleString('id-ID') + '</text><text x="90" y="102" text-anchor="middle" class="donut-center-label">TOTAL</text></svg><div class="donut-legend">' + segs.map(function (s) { return '<div class="legend-item"><div class="legend-dot" style="background:' + s.color + ';"></div><span>' + s.label + ': <strong>' + s.value + '</strong></span></div>'; }).join('') + '</div>';
}

var CABDIS_ORDER = [
    'Cabang Dinas Wilayah I',
    'Cabang Dinas Wilayah II',
    'Cabang Dinas Wilayah III',
    'Cabang Dinas Wilayah IV',
    'Cabang Dinas Wilayah V',
    'Cabang Dinas Wilayah VI',
    'Cabang Dinas Wilayah VII',
    'Cabang Dinas Wilayah VIII',
    'Cabang Dinas Wilayah IX',
    'Cabang Dinas Wilayah X',
    'Cabang Dinas Wilayah XI',
    'Cabang Dinas Wilayah XII',
    'Cabang Dinas Wilayah XIII',
    'Cabang Dinas Wilayah XIV',
    'Dinas Pendidikan Provinsi Sumatera Utara',
    'UPTD TIKP Dinas Pendidikan Provinsi Sumatera Utara'
];

function renderWilayahTable(stats) {
    var tbody = document.getElementById('wilayahBody');
    if (!tbody) return;
    var grouped = stats.perWilayahGrouped || {};
    var total = stats.totalKeseluruhan || 1;

    // Gabungkan urutan baku I s/d XIV + kunci tambahan jika ada
    var orderedKeys = CABDIS_ORDER.slice();
    Object.keys(grouped).forEach(function (k) {
        if (orderedKeys.indexOf(k) === -1) orderedKeys.push(k);
    });

    var htmlRows = [];
    orderedKeys.forEach(function (skName, idx) {
        var skObj = grouped[skName] || { total: 0, kabKota: {} };
        var skTotal = skObj.total || 0;
        var skPct = ((skTotal / total) * 100).toFixed(1);

        var isProvUnit = isDinasOrUptd(skName);
        var provBadge = isProvUnit
            ? ' <span style="font-size:10px;font-weight:600;color:#1a237e;background:rgba(26,35,126,0.08);padding:2px 8px;border-radius:999px;margin-left:6px;vertical-align:middle;">Unit Provinsi</span>'
            : '';

        htmlRows.push(
            '<tr style="background:' + (isProvUnit ? 'rgba(26,35,126,0.07)' : 'rgba(26,35,126,0.045)') + ';">' +
            '<td style="text-align:center;font-weight:700;color:var(--accent-blue);">' + (idx + 1) + '</td>' +
            '<td style="font-weight:700;color:var(--text-primary);">' + escapeHtml(skName) + provBadge + '</td>' +
            '<td style="font-weight:700;color:var(--accent-blue);">' + skTotal + '</td>' +
            '<td><div style="display:flex;align-items:center;gap:8px;"><div style="flex:1;height:7px;background:rgba(0,0,0,0.07);border-radius:4px;overflow:hidden;"><div style="height:100%;width:' + skPct + '%;background:' + (isProvUnit ? 'var(--gradient-6)' : 'var(--gradient-1)') + ';border-radius:4px;transition:width 0.8s ease;"></div></div><span style="font-size:11px;font-weight:700;color:var(--accent-blue);min-width:40px;">' + skPct + '%</span></div></td>' +
            '</tr>'
        );

        // Dinas Pendidikan Provsu & UPTD TIKP adalah unit provinsi (tanpa sub-baris Kab/Kota)
        if (isProvUnit) return;

        // Urutan baku Kab/Kota di bawah masing-masing Cabang Dinas (case-insensitive)
        var fallbackMap = {
            'Cabang Dinas Wilayah XII': ['Kabupaten Padang Lawas', 'Kabupaten Padang Lawas Utara'],
            'Cabang Dinas Wilayah XIV': ['Kabupaten Nias Barat', 'Kabupaten Nias Selatan']
        };
        var refMap = (satuanKerjaMapGlobal && satuanKerjaMapGlobal[skName]) ? satuanKerjaMapGlobal[skName] : (fallbackMap[skName] || []);
        var canonicalKabs = refMap.slice();
        var actualKabMap = {};
        Object.keys(skObj.kabKota || {}).forEach(function (kb) {
            var normKey = String(kb || '').trim().toLowerCase();
            actualKabMap[normKey] = (actualKabMap[normKey] || 0) + (skObj.kabKota[kb] || 0);
            var alreadyInList = canonicalKabs.some(function (ck) { return String(ck || '').trim().toLowerCase() === normKey; });
            if (!alreadyInList) canonicalKabs.push(kb);
        });

        canonicalKabs.forEach(function (kabName) {
            var kVal = actualKabMap[String(kabName || '').trim().toLowerCase()] || 0;
            if (kVal === 0 && skTotal === 0) return;
            var kPct = ((kVal / total) * 100).toFixed(1);
            htmlRows.push(
                '<tr>' +
                '<td></td>' +
                '<td style="padding-left:28px;color:var(--text-secondary);font-size:12px;">↳ ' + escapeHtml(kabName) + '</td>' +
                '<td style="font-weight:600;color:var(--text-secondary);font-size:12px;">' + kVal + '</td>' +
                '<td><div style="display:flex;align-items:center;gap:8px;"><div style="flex:1;height:5px;background:rgba(0,0,0,0.05);border-radius:3px;overflow:hidden;"><div style="height:100%;width:' + kPct + '%;background:var(--gradient-3);border-radius:3px;transition:width 0.8s ease;"></div></div><span style="font-size:11px;color:var(--text-muted);min-width:40px;">' + kPct + '%</span></div></td>' +
                '</tr>'
            );
        });
    });

    tbody.innerHTML = htmlRows.join('');
}

// ============================================================
// IMPORT EXCEL SKPP (ADMIN ONLY — SHEETJS)
// ============================================================
var parsedImportRows = [];

function downloadSkppTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Pustaka Excel (SheetJS) belum termuat. Muat ulang halaman.', 'error');
        return;
    }
    var headers = ['NO', 'NIP', 'NAMA', 'ASAL SEKOLAH', 'JABATAN', 'KAB/KOTA', 'KEPENTINGAN', 'TGL SKPP', 'NO SKPP', 'KETERANGAN'];
    var sample = [1, '196808041992031001', 'Contoh Nama Pegawai, S.Pd', 'SMAN 1 Medan', 'Guru', 'Kota Medan', 'Pensiun (BUP / APS / Uzur)', '15/01/2026', '800/001/SKPP/2026', 'Arsip Januari 2026'];
    var ws = XLSX.utils.aoa_to_sheet([headers, sample]);
    // Pastikan NIP (kolom B / index 1) dan TGL SKPP (kolom H / index 7) bertipe teks murni
    var nipRef = XLSX.utils.encode_cell({ r: 1, c: 1 });
    if (ws[nipRef]) { ws[nipRef].t = 's'; ws[nipRef].z = '@'; }
    var tglRef = XLSX.utils.encode_cell({ r: 1, c: 7 });
    if (ws[tglRef]) { ws[tglRef].t = 's'; ws[tglRef].z = '@'; }
    ws['!cols'] = [
        { wch: 6 }, { wch: 22 }, { wch: 28 }, { wch: 30 }, { wch: 20 },
        { wch: 22 }, { wch: 28 }, { wch: 14 }, { wch: 24 }, { wch: 26 }
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'REKAP_SKPP');
    XLSX.writeFile(wb, 'Template_Import_SKPP_SIDILAGA.xlsx');
    showToast('Template Excel berhasil diunduh.', 'success');
}

var BULAN_CLIENT_MAP = {
    'januari': 1, 'jan': 1, 'january': 1,
    'februari': 2, 'feb': 2, 'pebruari': 2, 'february': 2,
    'maret': 3, 'mar': 3, 'march': 3,
    'april': 4, 'apr': 4,
    'mei': 5, 'may': 5,
    'juni': 6, 'jun': 6, 'june': 6,
    'juli': 7, 'jul': 7, 'july': 7,
    'agustus': 8, 'agt': 8, 'agu': 8, 'aug': 8, 'august': 8,
    'september': 9, 'sep': 9, 'sept': 9,
    'oktober': 10, 'okt': 10, 'oct': 10, 'october': 10,
    'november': 11, 'nov': 11, 'nop': 11, 'nopember': 11,
    'desember': 12, 'des': 12, 'dec': 12, 'december': 12
};

var KAB_KOTA_CLIENT_ALIAS = {
    'medan': 'Kota Medan', 'kotamedan': 'Kota Medan',
    'deliserdang': 'Kabupaten Deli Serdang', 'kabdeliserdang': 'Kabupaten Deli Serdang', 'kabupatendeliserdang': 'Kabupaten Deli Serdang',
    'binjai': 'Kota Binjai', 'kotabinjai': 'Kota Binjai',
    'langkat': 'Kabupaten Langkat', 'kablangkat': 'Kabupaten Langkat', 'kabupatenlangkat': 'Kabupaten Langkat',
    'serdangbedagai': 'Kabupaten Serdang Bedagai', 'sergai': 'Kabupaten Serdang Bedagai', 'kabserdangbedagai': 'Kabupaten Serdang Bedagai', 'kabupatenserdangbedagai': 'Kabupaten Serdang Bedagai',
    'tebingtinggi': 'Kota Tebing Tinggi', 'kotatebingtinggi': 'Kota Tebing Tinggi',
    'karo': 'Kabupaten Karo', 'tanahkaro': 'Kabupaten Karo', 'kabkaro': 'Kabupaten Karo', 'kabupatenkaro': 'Kabupaten Karo',
    'dairi': 'Kabupaten Dairi', 'kabdairi': 'Kabupaten Dairi', 'kabupatendairi': 'Kabupaten Dairi',
    'pakpakbharat': 'Kabupaten Pakpak Bharat', 'pakpakbarat': 'Kabupaten Pakpak Bharat', 'kabpakpakbharat': 'Kabupaten Pakpak Bharat', 'kabupatenpakpakbharat': 'Kabupaten Pakpak Bharat',
    'batubara': 'Kabupaten Batubara', 'kabbatubara': 'Kabupaten Batubara', 'kabupatenbatubara': 'Kabupaten Batubara',
    'asahan': 'Kabupaten Asahan', 'kabasahan': 'Kabupaten Asahan', 'kabupatenasahan': 'Kabupaten Asahan',
    'tanjungbalai': 'Kota Tanjungbalai', 'kotatanjungbalai': 'Kota Tanjungbalai',
    'pematangsiantar': 'Kota Pematang Siantar', 'siantar': 'Kota Pematang Siantar', 'kotapematangsiantar': 'Kota Pematang Siantar', 'kotasiantar': 'Kota Pematang Siantar',
    'simalungun': 'Kabupaten Simalungun', 'kabsimalungun': 'Kabupaten Simalungun', 'kabupatensimalungun': 'Kabupaten Simalungun',
    'labuhanbatu': 'Kabupaten Labuhan Batu', 'kablabuhanbatu': 'Kabupaten Labuhan Batu', 'kabupatenlabuhanbatu': 'Kabupaten Labuhan Batu',
    'labuhanbatuutara': 'Kabupaten Labuhan Batu Utara', 'labura': 'Kabupaten Labuhan Batu Utara', 'kablabura': 'Kabupaten Labuhan Batu Utara', 'kablabuhanbatuutara': 'Kabupaten Labuhan Batu Utara', 'kabupatenlabuhanbatuutara': 'Kabupaten Labuhan Batu Utara',
    'labuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan', 'labusel': 'Kabupaten Labuhan Batu Selatan', 'kablabusel': 'Kabupaten Labuhan Batu Selatan', 'kablabuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan', 'kabupatenlabuhanbatuselatan': 'Kabupaten Labuhan Batu Selatan',
    'toba': 'Kabupaten Toba', 'tobasamosir': 'Kabupaten Toba', 'tobasa': 'Kabupaten Toba', 'kabtoba': 'Kabupaten Toba', 'kabtobasamosir': 'Kabupaten Toba', 'kabupatentoba': 'Kabupaten Toba', 'kabupatentobasamosir': 'Kabupaten Toba',
    'samosir': 'Kabupaten Samosir', 'kabsamosir': 'Kabupaten Samosir', 'kabupatensamosir': 'Kabupaten Samosir',
    'humbanghasundutan': 'Kabupaten Humbang Hasundutan', 'humbahas': 'Kabupaten Humbang Hasundutan', 'kabhumbahas': 'Kabupaten Humbang Hasundutan', 'kabhumbanghasundutan': 'Kabupaten Humbang Hasundutan', 'kabupatenhumbanghasundutan': 'Kabupaten Humbang Hasundutan',
    'tapanuliutara': 'Kabupaten Tapanuli Utara', 'taput': 'Kabupaten Tapanuli Utara', 'kabtaput': 'Kabupaten Tapanuli Utara', 'kabtapanuliutara': 'Kabupaten Tapanuli Utara', 'kabupatentapanuliutara': 'Kabupaten Tapanuli Utara',
    'tapanulitengah': 'Kabupaten Tapanuli Tengah', 'tapteng': 'Kabupaten Tapanuli Tengah', 'kabtapteng': 'Kabupaten Tapanuli Tengah', 'kabtapanulitengah': 'Kabupaten Tapanuli Tengah', 'kabupatentapanulitengah': 'Kabupaten Tapanuli Tengah',
    'sibolga': 'Kota Sibolga', 'kotasibolga': 'Kota Sibolga',
    'tapanuliselatan': 'Kabupaten Tapanuli Selatan', 'tapsel': 'Kabupaten Tapanuli Selatan', 'kabtapsel': 'Kabupaten Tapanuli Selatan', 'kabtapanuliselatan': 'Kabupaten Tapanuli Selatan', 'kabupatentapanuliselatan': 'Kabupaten Tapanuli Selatan',
    'mandailingnatal': 'Kabupaten Mandailing Natal', 'madina': 'Kabupaten Mandailing Natal', 'kabmadina': 'Kabupaten Mandailing Natal', 'kabmandailingnatal': 'Kabupaten Mandailing Natal', 'kabupatenmandailingnatal': 'Kabupaten Mandailing Natal',
    'padangsidempuan': 'Kota Padangsidempuan', 'padangsidimpuan': 'Kota Padangsidempuan', 'sidempuan': 'Kota Padangsidempuan', 'sidimpuan': 'Kota Padangsidempuan', 'kotapadangsidempuan': 'Kota Padangsidempuan', 'kotapadangsidimpuan': 'Kota Padangsidempuan',
    'padanglawas': 'Kabupaten Padang Lawas', 'palas': 'Kabupaten Padang Lawas', 'kabpalas': 'Kabupaten Padang Lawas', 'kabpadanglawas': 'Kabupaten Padang Lawas', 'kabupatenpadanglawas': 'Kabupaten Padang Lawas',
    'padanglawasutara': 'Kabupaten Padang Lawas Utara', 'paluta': 'Kabupaten Padang Lawas Utara', 'kabpaluta': 'Kabupaten Padang Lawas Utara', 'kabpadanglawasutara': 'Kabupaten Padang Lawas Utara', 'kabupatenpadanglawasutara': 'Kabupaten Padang Lawas Utara',
    'nias': 'Kabupaten Nias', 'kabnias': 'Kabupaten Nias', 'kabupatennias': 'Kabupaten Nias',
    'niasutara': 'Kabupaten Nias Utara', 'nisut': 'Kabupaten Nias Utara', 'kabnisut': 'Kabupaten Nias Utara', 'kabniasutara': 'Kabupaten Nias Utara', 'kabupatenniasutara': 'Kabupaten Nias Utara',
    'gunungsitoli': 'Kota Gunungsitoli', 'kotagunungsitoli': 'Kota Gunungsitoli',
    'niasbarat': 'Kabupaten Nias Barat', 'nibar': 'Kabupaten Nias Barat', 'kabnibar': 'Kabupaten Nias Barat', 'kabniasbarat': 'Kabupaten Nias Barat', 'kabupatenniasbarat': 'Kabupaten Nias Barat',
    'niasselatan': 'Kabupaten Nias Selatan', 'nisel': 'Kabupaten Nias Selatan', 'kabnisel': 'Kabupaten Nias Selatan', 'kabniasselatan': 'Kabupaten Nias Selatan', 'kabupatenniasselatan': 'Kabupaten Nias Selatan'
};

function normalizeKabKotaClient(raw) {
    var s = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!s) return '';
    var compact = s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (KAB_KOTA_CLIENT_ALIAS[compact]) return KAB_KOTA_CLIENT_ALIAS[compact];
    var stripped = compact.replace(/^(kabupaten|kab|kota)/, '');
    if (KAB_KOTA_CLIENT_ALIAS[stripped]) return KAB_KOTA_CLIENT_ALIAS[stripped];
    return s;
}

function normalizeExcelDate(val) {
    if (val === null || val === undefined || val === '') return '';
    var pad2 = function (n) { return String(n).padStart(2, '0'); };

    if (typeof val === 'number' && val > 25000 && val < 80000) {
        var dt = XLSX.SSF.parse_date_code(val);
        if (dt) return pad2(dt.d) + '/' + pad2(dt.m) + '/' + dt.y;
    }
    var s = String(val).trim().replace(/^'+/, '');
    if (!s) return '';

    if (/^\d{5}(\.\d+)?$/.test(s)) {
        var num = parseFloat(s);
        if (num > 25000 && num < 80000) {
            var dt2 = XLSX.SSF.parse_date_code(num);
            if (dt2) return pad2(dt2.d) + '/' + pad2(dt2.m) + '/' + dt2.y;
        }
    }

    var ymd = s.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
    if (ymd) return pad2(ymd[3]) + '/' + pad2(ymd[2]) + '/' + ymd[1];

    var dmy = s.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{2,4})/);
    if (dmy) {
        var d = parseInt(dmy[1], 10);
        var m = parseInt(dmy[2], 10);
        var y = parseInt(dmy[3], 10);
        if (y < 100) y += (y >= 50 ? 1900 : 2000);
        if (m > 12 && d <= 12) { var tmp = d; d = m; m = tmp; }
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return pad2(d) + '/' + pad2(m) + '/' + y;
        }
    }

    var txt = s.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{2,4})/);
    if (txt && BULAN_CLIENT_MAP[txt[2]]) {
        var y2 = parseInt(txt[3], 10);
        if (y2 < 100) y2 += (y2 >= 50 ? 1900 : 2000);
        return pad2(txt[1]) + '/' + pad2(BULAN_CLIENT_MAP[txt[2]]) + '/' + y2;
    }

    return s;
}

function autoMapKepentinganClient(rawText) {
    var raw = String(rawText || '').trim();
    if (!raw) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Pensiun (BUP / APS / Uzur)', raw: '', mapped: true };
    }
    var low = raw.toLowerCase().replace(/\s+/g, ' ');

    if (/(meninggal|wafat|udw|terusan|tewas|almarhum|\balm\b)/.test(low)) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Meninggal Dunia (Gaji Terusan & UDW)', raw: raw, mapped: true };
    }
    if (/(pensiun|\bbup\b|\baps\b|uzur|purna|janda|duda)/.test(low)) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Pensiun (BUP / APS / Uzur)', raw: raw, mapped: true };
    }
    if (/(cltn|cuti di luar|cuti luar)/.test(low)) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Cuti di Luar Tanggungan Negara (CLTN)', raw: raw, mapped: true };
    }
    if (/(mutasi masuk|pengaktifan|aktif kembali)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Mutasi Masuk / Pengaktifan Kembali', raw: raw, mapped: true };
    }
    if (/(mutasi|pindah|alih tugas|keluar instansi)/.test(low)) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Mutasi Keluar Instansi', raw: raw, mapped: true };
    }
    if (/(berhenti|pemberhentian|\btdh\b|\bdh\b|\bptdh\b|pecat|mengundurkan|hukdis|hukuman disiplin)/.test(low)) {
        return { kategori: 'Penghentian Gaji & SKPP', jenis: 'Pemberhentian (DH / TDH / Sementara)', raw: raw, mapped: true };
    }
    if (/(\bkgb\b|gaji berkala|berkala)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Kenaikan Gaji Berkala (KGB)', raw: raw, mapped: true };
    }
    if (/(kenaikan pangkat|naik pangkat|\bkp\b)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Kenaikan Pangkat (KP)', raw: raw, mapped: true };
    }
    if (/(cpns|pppk|perubahan status)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Perubahan Status (CPNS ke PNS / PPPK)', raw: raw, mapped: true };
    }
    if (/(\bkp4\b|tunjangan keluarga|keluarga|nikah|cerai|\banak\b|suami|istri)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Tunjangan Keluarga (KP4)', raw: raw, mapped: true };
    }
    if (/(tunjangan jabatan|fungsional|struktural)/.test(low)) {
        return { kategori: 'Perubahan Data Gaji', jenis: 'Perubahan Tunjangan Jabatan', raw: raw, mapped: true };
    }
    if (/(kekurangan|rapel)/.test(low)) {
        return { kategori: 'Kekurangan & Gaji Susulan', jenis: 'Kekurangan Gaji (Rapel)', raw: raw, mapped: true };
    }
    if (/(susulan)/.test(low)) {
        return { kategori: 'Kekurangan & Gaji Susulan', jenis: 'Gaji Susulan', raw: raw, mapped: true };
    }
    if (/(1721|pajak|bukti potong|\ba2\b)/.test(low)) {
        return { kategori: 'Administrasi Gaji', jenis: 'Bukti Potong Pajak (1721-A2)', raw: raw, mapped: true };
    }
    if (/(rekening|\bbank\b)/.test(low)) {
        return { kategori: 'Administrasi Gaji', jenis: 'Perubahan Nomor Rekening Gaji', raw: raw, mapped: true };
    }
    if (/(potongan|koperasi|bpjs|iuran)/.test(low)) {
        return { kategori: 'Administrasi Gaji', jenis: 'Penyesuaian Potongan Gaji', raw: raw, mapped: true };
    }
    if (/(slip|penghasilan|surat keterangan)/.test(low)) {
        return { kategori: 'Administrasi Gaji', jenis: 'Surat Keterangan Penghasilan / Slip Gaji', raw: raw, mapped: true };
    }
    return { kategori: 'Penghentian Gaji & SKPP', jenis: raw, raw: raw, mapped: false };
}

function normalizeNipExcel(rawVal, formattedVal) {
    var fmt = String(formattedVal === undefined || formattedVal === null ? '' : formattedVal).trim();
    if (fmt && !/[eE][+-]?\d+/.test(fmt)) {
        var fmtDigits = fmt.replace(/\D/g, '');
        if (fmtDigits.length >= 9) return fmtDigits;
    }
    if (typeof rawVal === 'number' && isFinite(rawVal)) {
        return Math.round(rawVal).toLocaleString('fullwide', { useGrouping: false }).replace(/\D/g, '');
    }
    var rawStr = String(rawVal === undefined || rawVal === null ? '' : rawVal).trim();
    if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(rawStr)) {
        var num = Number(rawStr);
        if (isFinite(num)) {
            return Math.round(num).toLocaleString('fullwide', { useGrouping: false }).replace(/\D/g, '');
        }
    }
    return rawStr.replace(/\D/g, '');
}

function mapExcelRow(rawObj, fmtObj) {
    var norm = {};
    var normFmt = {};
    Object.keys(rawObj || {}).forEach(function (k) {
        var cleanKey = String(k).toUpperCase().replace(/[^A-Z0-9]/g, '');
        norm[cleanKey] = rawObj[k];
    });
    Object.keys(fmtObj || {}).forEach(function (k) {
        var cleanKey = String(k).toUpperCase().replace(/[^A-Z0-9]/g, '');
        normFmt[cleanKey] = fmtObj[k];
    });
    var rawKep = String(norm['KEPENTINGAN'] || norm['JENISLAYANAN'] || norm['URUSAN'] || '').trim();
    var mappedKep = autoMapKepentinganClient(rawKep);
    var rawKab = String(norm['KABKOTA'] || norm['KABUPATENKOTA'] || '').trim();
    var normKab = normalizeKabKotaClient(rawKab);
    return {
        nama: String(norm['NAMA'] || norm['NAMAPEGAWAI'] || norm['NAMAPEMOHON'] || '').trim(),
        nip: normalizeNipExcel(norm['NIP'], normFmt['NIP']),
        statusPegawai: String(norm['STATUSPEGAWAI'] || norm['JENISASN'] || norm['STATUSASN'] || '').trim().toUpperCase(),
        jabatan: String(norm['JABATAN'] || '').trim(),
        kabKota: normKab,
        _kabKotaRaw: rawKab,
        asalSekolah: String(norm['ASALSEKOLAH'] || norm['ASALSEKOLAHUNIT'] || norm['UNITKERJA'] || '').trim(),
        kepentingan: mappedKep.jenis,
        _kepentinganRaw: rawKep,
        _kategoriAuto: mappedKep.kategori,
        tglSkpp: normalizeExcelDate(norm['TGLSKPP'] || norm['TANGGALSKPP'] || ''),
        noSkpp: String((normFmt['NOSKPP'] !== undefined && normFmt['NOSKPP'] !== '' ? normFmt['NOSKPP'] : norm['NOSKPP']) || norm['NOMORSKPP'] || '').trim(),
        keterangan: String(norm['KETERANGAN'] || norm['KETRANGAN'] || '').trim()
    };
}

function detectExcelHeaderRow(aoa) {
    var known = ['NIP', 'NAMA', 'NAMAPEGAWAI', 'NAMAPEMOHON', 'KEPENTINGAN', 'NOSKPP', 'TGLSKPP', 'ASALSEKOLAH', 'KABKOTA'];
    var maxScan = Math.min(aoa.length, 10);
    for (var r = 0; r < maxScan; r++) {
        var row = aoa[r] || [];
        var hits = 0;
        row.forEach(function (cell) {
            var ck = String(cell || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (known.indexOf(ck) !== -1) hits++;
        });
        if (hits >= 2) return r;
    }
    return 0;
}

function handleRepairExistingData() {
    if (SESSION.role !== 'admin') {
        showToast('Hanya admin yang dapat menjalankan perbaikan data.', 'error');
        return;
    }
    openUiDialog({
        tone: 'primary',
        icon: 'auto_fix_high',
        title: 'Rapikan Data Terimpor?',
        desc: 'Sistem akan menyeragamkan nama Kab/Kota & Cabang Dinas (berbasis data Sekolah), memisahkan Dinas Provsu/UPTD TIKP, memperbaiki Tanggal SKPP serial, serta memetakan singkatan layanan.',
        cancelText: 'Batal',
        confirmText: 'Jalankan Perbaikan',
        confirmIcon: 'auto_fix_high',
        confirmClass: 'btn-primary',
        onConfirm: function () {
            showLoading();
            google.script.run
                .withSuccessHandler(function (res) {
                    hideLoading();
                    if (handleUnauthorized(res)) return;
                    if (res && res.status === 'success') {
                        invalidateClientCache('all');
                        openUiDialog({
                            tone: 'success',
                            icon: 'verified',
                            title: 'Perbaikan Data Selesai',
                            desc: 'Sebanyak ' + (res.fixedRows || 0) + ' baris pada sheet DATA telah berhasil dirapikan.',
                            extraHtml: '<div class="ui-dialog-metrics">' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#1a237e;">' + (res.fixedKab || 0) + '</div><div class="ui-metric-lbl">Wilayah</div></div>' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#0277bd;">' + (res.fixedDate || 0) + '</div><div class="ui-metric-lbl">Tanggal</div></div>' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#2e7d32;">' + (res.fixedLayanan || 0) + '</div><div class="ui-metric-lbl">Layanan</div></div>' +
                                '</div>',
                            cancelText: 'Tutup',
                            confirmText: 'Lihat Dashboard',
                            confirmIcon: 'dashboard',
                            confirmClass: 'btn-primary',
                            onConfirm: function () { navigateTo('dashboard'); }
                        });
                    } else {
                        showToast((res && res.message) ? res.message : 'Gagal memperbaiki data.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    hideLoading();
                    showToast('Gagal menjalankan perbaikan: ' + err.message, 'error');
                })
                .repairExistingData(SESSION.token);
        }
    });
}

function handleImportFileSelect(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var extM = String(file.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    var ext = extM ? extM[1] : '';
    if (['xlsx', 'xls', 'csv'].indexOf(ext) === -1) {
        event.target.value = '';
        showToast('Format file tidak didukung. Pilih file Excel (.xlsx, .xls) atau .csv.', 'error');
        return;
    }
    if (typeof XLSX === 'undefined') {
        event.target.value = '';
        showToast('Pustaka Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    showLoading();
    var reader = new FileReader();
    reader.onerror = function () {
        hideLoading();
        event.target.value = '';
        showToast('Gagal membaca file dari perangkat. Pastikan file tidak rusak atau sedang terbuka.', 'error');
    };
    reader.onload = function (e) {
        try {
            var data = new Uint8Array(e.target.result);
            var wb = XLSX.read(data, { type: 'array' });
            var firstSheet = wb.SheetNames[0];
            var ws = wb.Sheets[firstSheet];
            var rawAoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
            var headerIdx = detectExcelHeaderRow(rawAoa);
            var rawRows = XLSX.utils.sheet_to_json(ws, { range: headerIdx, defval: '', raw: true });
            var fmtRows = XLSX.utils.sheet_to_json(ws, { range: headerIdx, defval: '', raw: false });

            if (!rawRows || rawRows.length === 0) {
                hideLoading();
                showToast('File Excel kosong atau header tidak terbaca.', 'error');
                return;
            }

            var mapped = rawRows.map(function (row, idx) {
                return mapExcelRow(row, fmtRows[idx] || {});
            }).filter(function (r) {
                return r.nama || r.nip || r.noSkpp;
            });

            // Cek duplikat ke backend (NIP + No_SKPP)
            google.script.run
                .withSuccessHandler(function (res) {
                    hideLoading();
                    if (handleUnauthorized(res)) return;
                    if (!res || res.status === 'error') {
                        showToast((res && res.message) ? res.message : 'Gagal memeriksa data duplikat di server.', 'error');
                        return;
                    }
                    var existingSet = new Set(Array.isArray(res.keys) ? res.keys : []);
                    var seenInFile = new Set();

                    parsedImportRows = mapped.map(function (r) {
                        var statusValid = 'valid';
                        var reason = 'Siap Impor';
                        if (!r.nama || !r.nip) {
                            statusValid = 'invalid';
                            reason = 'Nama / NIP kosong';
                        } else if (r.noSkpp) {
                            var key = r.nip + '|' + r.noSkpp.toLowerCase();
                            if (existingSet.has(key) || seenInFile.has(key)) {
                                statusValid = 'duplicate';
                                reason = 'Duplikat (NIP + No SKPP)';
                            } else {
                                seenInFile.add(key);
                            }
                        }
                        r._validStatus = statusValid;
                        r._reason = reason;
                        return r;
                    });

                    renderImportPreview();
                })
                .withFailureHandler(function (err) {
                    hideLoading();
                    showToast('Gagal memeriksa duplikat: ' + err.message, 'error');
                })
                .getExistingSkppKeys(SESSION.token);
        } catch (err) {
            hideLoading();
            event.target.value = '';
            showToast('Gagal membaca file Excel: ' + err.message, 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

function renderImportPreview() {
    var cValid = 0, cDup = 0, cInv = 0;
    parsedImportRows.forEach(function (r) {
        if (r._validStatus === 'valid') cValid++;
        else if (r._validStatus === 'duplicate') cDup++;
        else cInv++;
    });

    document.getElementById('impTotal').textContent = parsedImportRows.length;
    document.getElementById('impValid').textContent = cValid;
    document.getElementById('impDup').textContent = cDup;
    document.getElementById('impInvalid').textContent = cInv;
    document.getElementById('impBtnCount').textContent = cValid;
    document.getElementById('btnRunImport').disabled = (cValid === 0);

    document.getElementById('importSummaryBar').style.display = 'flex';
    document.getElementById('importPreviewContainer').style.display = 'block';

    var tbody = document.getElementById('importPreviewBody');
    tbody.innerHTML = parsedImportRows.map(function (r, idx) {
        var badgeStyle = r._validStatus === 'valid'
            ? 'background:rgba(46,125,50,0.1);color:#2e7d32;'
            : (r._validStatus === 'duplicate'
                ? 'background:rgba(230,81,0,0.12);color:#e65100;'
                : 'background:rgba(198,40,40,0.12);color:#c62828;');
        return '<tr>' +
            '<td style="text-align:center;">' + (idx + 1) + '</td>' +
            '<td><span style="padding:3px 8px;border-radius:10px;font-size:10px;font-weight:700;' + badgeStyle + '">' + escapeHtml(r._reason) + '</span></td>' +
            '<td><strong>' + escapeHtml(r.nama || '-') + '</strong><br><span style="font-family:monospace;font-size:11px;color:var(--accent-blue);">' + escapeHtml(r.nip || '-') + '</span></td>' +
            '<td>' + escapeHtml(r.jabatan || '-') + '<br><span style="font-size:11px;color:var(--text-muted);">' + escapeHtml(r.asalSekolah || '-') + ' (' + escapeHtml(r.kabKota || '-') + ')' + (r._kabKotaRaw && r._kabKotaRaw.toLowerCase() !== (r.kabKota || '').toLowerCase() ? ' <em>[Excel: ' + escapeHtml(r._kabKotaRaw) + ']</em>' : '') + '</span></td>' +
            '<td><strong>' + escapeHtml(r.kepentingan || '-') + '</strong>' + (r._kepentinganRaw && r._kepentinganRaw !== r.kepentingan ? '<br><span style="font-size:10px;color:var(--text-muted);">Excel: "' + escapeHtml(r._kepentinganRaw) + '"</span>' : '') + '</td>' +
            '<td>' + escapeHtml(r.noSkpp || '-') + '<br><span style="font-size:11px;color:var(--text-muted);">' + escapeHtml(r.tglSkpp || '-') + '</span></td>' +
            '<td>' + escapeHtml(r.keterangan || '-') + '</td>' +
            '</tr>';
    }).join('');
}

function resetImportPreview() {
    parsedImportRows = [];
    var fi = document.getElementById('importFileInput');
    if (fi) fi.value = '';
    var sb = document.getElementById('importSummaryBar');
    if (sb) sb.style.display = 'none';
    var pc = document.getElementById('importPreviewContainer');
    if (pc) pc.style.display = 'none';
    var pb = document.getElementById('importPreviewBody');
    if (pb) pb.innerHTML = '';
}

function executeSkppImport() {
    var validRows = parsedImportRows.filter(function (r) { return r._validStatus === 'valid'; });
    if (validRows.length === 0) {
        showToast('Tidak ada data valid untuk diimpor.', 'warning', 'Data Kosong');
        return;
    }
    var dupCount = parsedImportRows.filter(function (r) { return r._validStatus === 'duplicate'; }).length;
    var invCount = parsedImportRows.filter(function (r) { return r._validStatus === 'invalid'; }).length;
    var defaultStatus = document.getElementById('importDefaultStatus').value;

    openUiDialog({
        tone: 'primary',
        icon: 'cloud_upload',
        title: 'Konfirmasi Import Data SKPP',
        desc: 'Data valid akan ditambahkan ke sheet DATA dengan status awal "' + defaultStatus + '" dan dipetakan otomatis ke wilayah masing-masing.',
        extraHtml: '<div class="ui-dialog-metrics">' +
            '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#2e7d32;">' + validRows.length + '</div><div class="ui-metric-lbl">Siap Impor</div></div>' +
            '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#e65100;">' + dupCount + '</div><div class="ui-metric-lbl">Duplikat</div></div>' +
            '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#c62828;">' + invCount + '</div><div class="ui-metric-lbl">Tidak Valid</div></div>' +
            '</div>',
        cancelText: 'Batal',
        confirmText: 'Mulai Import (' + validRows.length + ')',
        confirmIcon: 'cloud_upload',
        confirmClass: 'btn-success',
        onConfirm: function () {
            showLoading();
            google.script.run
                .withSuccessHandler(function (res) {
                    hideLoading();
                    if (handleUnauthorized(res)) return;
                    if (res && res.status === 'success') {
                        invalidateClientCache('all');
                        resetImportPreview();
                        openUiDialog({
                            tone: 'success',
                            icon: 'task_alt',
                            title: 'Import Data Berhasil',
                            desc: 'Data Excel SKPP telah tersimpan dan tersinkron ke database SIDILAGA.',
                            extraHtml: '<div class="ui-dialog-metrics">' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#2e7d32;">' + (res.inserted || 0) + '</div><div class="ui-metric-lbl">Berhasil Masuk</div></div>' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#e65100;">' + (res.skippedDuplicate || 0) + '</div><div class="ui-metric-lbl">Duplikat</div></div>' +
                                '<div class="ui-metric-pill"><div class="ui-metric-val" style="color:#c62828;">' + (res.skippedInvalid || 0) + '</div><div class="ui-metric-lbl">Tidak Valid</div></div>' +
                                '</div>',
                            cancelText: 'Tutup',
                            confirmText: 'Lihat Data Layanan',
                            confirmIcon: 'table_chart',
                            confirmClass: 'btn-primary',
                            onConfirm: function () { navigateTo('data'); }
                        });
                    } else {
                        showToast((res && res.message) ? res.message : 'Gagal mengimpor data.', 'error', 'Import Gagal');
                    }
                })
                .withFailureHandler(function (err) {
                    hideLoading();
                    showToast('Gagal mengimpor: ' + err.message, 'error', 'Import Gagal');
                })
                .importSkppBatch(SESSION.token, validRows.map(function (r) {
                    return {
                        nama: r.nama,
                        nip: r.nip,
                        statusPegawai: r.statusPegawai,
                        jabatan: r.jabatan,
                        kabKota: r.kabKota,
                        asalSekolah: r.asalSekolah,
                        kepentingan: r.kepentingan,
                        tglSkpp: r.tglSkpp,
                        noSkpp: r.noSkpp,
                        keterangan: r.keterangan
                    };
                }), {
                    defaultStatus: defaultStatus,
                    defaultKategori: 'Penghentian Gaji & SKPP'
                });
        }
    });
}

// ============================================================
// USER MANAGEMENT
// ============================================================
function loadUsers() {
    if (SESSION.role !== 'admin') return;
    showLoading();
    google.script.run
        .withSuccessHandler(function (data) {
            hideLoading();
            if (handleUnauthorized(data)) return;
            if (!data || data.status === 'error') {
                showToast((data && data.message) ? data.message : 'Gagal memuat daftar user.', 'error');
                return;
            }
            allUsers = Array.isArray(data) ? data : [];
            renderUsersTable();
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
        .getAllUsers(SESSION.token);
}

function openResetPwModalByIdx(idx) {
    var u = allUsers[idx];
    if (!u) return;
    openResetPwModal(u.username);
}

function handleDeleteUserByIdx(idx) {
    var u = allUsers[idx];
    if (!u) return;
    handleDeleteUser(u.username);
}

function renderUsersTable() {
    var tbody = document.getElementById('usersBody');
    if (!allUsers || allUsers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><span class="material-icons-round">person_off</span><h3>Belum Ada User</h3></div></td></tr>';
        return;
    }
    tbody.innerHTML = allUsers.map(function (u, idx) {
        var isSelf = String(u.username || '').toLowerCase() === String(SESSION.username || '').toLowerCase();
        var roleSafe = String(u.role || 'operator').toLowerCase().replace(/[^a-z]/g, '');
        var statusLow = String(u.status || 'Aktif').trim().toLowerCase();
        var statusCls = (statusLow === 'aktif' || statusLow === 'active') ? 'active' : 'inactive';
        return '<tr>' +
            '<td style="font-weight:600;color:var(--accent-blue);font-family:monospace;">' + escapeHtml(u.username) + '</td>' +
            '<td>' + escapeHtml(u.nama) + '</td>' +
            '<td><span class="role-badge ' + roleSafe + '">' + escapeHtml(u.role) + '</span></td>' +
            '<td><span class="status-badge ' + statusCls + '">' + escapeHtml(u.status || 'Aktif') + '</span></td>' +
            '<td style="color:var(--text-muted);font-size:12px;">' + escapeHtml(u.createdAt) + '</td>' +
            '<td style="display:flex;gap:6px;">' +
            '<button class="btn btn-secondary btn-sm" onclick="openResetPwModalByIdx(' + idx + ')" title="Reset Password"><span class="material-icons-round">lock_reset</span></button>' +
            (isSelf ? '' : '<button class="btn btn-danger btn-sm" onclick="handleDeleteUserByIdx(' + idx + ')" title="Hapus"><span class="material-icons-round">delete</span></button>') +
            '</td></tr>';
    }).join('');
}

function openAddUserModal() { document.getElementById('addUserModal').classList.add('active'); document.getElementById('addUserForm').reset(); }
function closeAddUserModal() { document.getElementById('addUserModal').classList.remove('active'); }

function handleAddUser(e) {
    e.preventDefault();
    var userData = {
        username: document.getElementById('newUsername').value.trim(),
        password: document.getElementById('newPassword').value,
        nama: document.getElementById('newNama').value.trim(),
        role: document.getElementById('newRole').value
    };
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(userData.username)) {
        showToast('Username hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung (3–32 karakter tanpa spasi).', 'error');
        return;
    }
    if (userData.password.trim().length < 5) {
        showToast('Password minimal 5 karakter.', 'error');
        return;
    }
    showLoading();
    google.script.run
        .withSuccessHandler(function (r) {
            hideLoading();
            if (handleUnauthorized(r)) return;
            if (r && r.status === 'success') { showToast(r.message, 'success'); closeAddUserModal(); loadUsers(); }
            else showToast((r && r.message) ? r.message : 'Gagal menambah user.', 'error');
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
        .addUser(SESSION.token, userData);
}

function handleDeleteUser(username) {
    openUiDialog({
        tone: 'danger',
        icon: 'person_remove',
        title: 'Hapus Akun Pengguna?',
        desc: 'Akun "' + username + '" akan dihapus permanen dan tidak lagi dapat mengakses SIDILAGA.',
        cancelText: 'Batal',
        confirmText: 'Ya, Hapus User',
        confirmIcon: 'delete',
        confirmClass: 'btn-danger',
        onConfirm: function () {
            showLoading();
            google.script.run
                .withSuccessHandler(function (r) {
                    hideLoading();
                    if (handleUnauthorized(r)) return;
                    if (r && r.status === 'success') { showToast(r.message, 'success', 'User Dihapus'); loadUsers(); }
                    else showToast((r && r.message) ? r.message : 'Gagal menghapus user.', 'error');
                })
                .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
                .deleteUser(SESSION.token, username);
        }
    });
}

var resetPwTargetUser = '';
function openResetPwModal(username) {
    resetPwTargetUser = username;
    document.getElementById('resetPwUsername').textContent = username;
    document.getElementById('resetPwModal').classList.add('active');
    document.getElementById('resetPwForm').reset();
}
function closeResetPwModal() { document.getElementById('resetPwModal').classList.remove('active'); resetPwTargetUser = ''; }

function handleResetPassword(e) {
    e.preventDefault();
    var newPw = document.getElementById('newPwInput').value;
    var targetUser = resetPwTargetUser;
    if (newPw.trim().length < 5) {
        showToast('Password baru minimal 5 karakter.', 'error');
        return;
    }
    showLoading();
    google.script.run
        .withSuccessHandler(function (r) {
            hideLoading();
            if (handleUnauthorized(r)) return;
            if (r && r.status === 'success') { showToast('Password untuk "' + targetUser + '" berhasil direset.', 'success'); closeResetPwModal(); }
            else showToast((r && r.message) ? r.message : 'Gagal mereset password.', 'error');
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
        .resetPassword(SESSION.token, targetUser, newPw);
}



// ============================================================
// FEEDBACK FORM
// ============================================================
function setRating(groupId, val) {
    var group = document.getElementById(groupId);
    group.dataset.value = val;
    group.querySelectorAll('.fb-star').forEach(function (s) {
        s.classList.toggle('active', parseInt(s.dataset.val, 10) <= val);
    });
}

function selectRadioCard(el) {
    el.parentElement.querySelectorAll('.fb-radio-card').forEach(function (c) { c.classList.remove('selected'); });
    el.classList.add('selected');
}

function resetFeedbackForm() {
    document.getElementById('feedbackForm').reset();
    document.querySelectorAll('.fb-radio-card').forEach(function (c) { c.classList.remove('selected'); });
    ['fbRating1', 'fbRating2', 'fbRating3', 'fbRating4'].forEach(function (id) {
        var g = document.getElementById(id);
        g.dataset.value = '0';
        g.querySelectorAll('.fb-star').forEach(function (s) { s.classList.remove('active'); });
    });
}

function handleFeedbackSubmit(e) {
    e.preventDefault();
    var r1 = parseInt(document.getElementById('fbRating1').dataset.value, 10) || 0;
    var r2 = parseInt(document.getElementById('fbRating2').dataset.value, 10) || 0;
    var r3 = parseInt(document.getElementById('fbRating3').dataset.value, 10) || 0;
    var r4 = parseInt(document.getElementById('fbRating4').dataset.value, 10) || 0;

    if (r1 === 0 || r2 === 0 || r3 === 0 || r4 === 0) {
        showToast('Mohon isi semua penilaian (skala 1-5).', 'error');
        return;
    }

    var rekEl = document.querySelector('input[name="fbRekomendasi"]:checked');
    if (!rekEl) {
        showToast('Mohon pilih rekomendasi akhir.', 'error');
        return;
    }

    var feedbackData = {
        peran: document.getElementById('fbPeran').value,
        unitKerja: document.getElementById('fbUnitKerja').value.trim(),
        kemudahanAkses: r1,
        tampilanUI: r2,
        fiturPelacakan: r3,
        kecepatanSistem: r4,
        fiturMembantu: document.getElementById('fbFiturMembantu').value.trim(),
        kendala: document.getElementById('fbKendala').value.trim(),
        saran: document.getElementById('fbSaran').value.trim(),
        rekomendasi: rekEl.value
    };

    showLoading();
    google.script.run
        .withSuccessHandler(function (r) {
            hideLoading();
            if (handleUnauthorized(r)) return;
            if (r && r.status === 'success') {
                showToast(r.message, 'success');
                resetFeedbackForm();
            } else {
                showToast((r && r.message) ? r.message : 'Gagal menyimpan masukan.', 'error');
            }
        })
        .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
        .submitFeedback(SESSION.token, feedbackData);
}

// ============================================================
// PENGATURAN PEJABAT PENANDATANGAN DINAMIS (ADMIN)
// ============================================================
function updateSignatoriesUpdatedBadge(label) {
    var el = document.getElementById('sigLastUpdated');
    if (!el) return;
    var text = String(label || OFFICIAL_SIGNATORIES_UPDATED_AT || 'Default Sistem').trim();
    el.innerHTML = '<span class="material-icons-round" style="font-size:15px;">history</span> Terakhir diperbarui: <strong>' + escapeHtml(text) + '</strong>';
}

function fillSignatoriesForm(sigObj) {
    var s = cloneSignatoriesObject(sigObj || OFFICIAL_SIGNATORIES);
    var map = {
        sigPgJabatan: s.pengelolaGaji.jabatan,
        sigPgNama: s.pengelolaGaji.nama,
        sigPgPangkat: s.pengelolaGaji.pangkat,
        sigPgNip: s.pengelolaGaji.nip,
        sigKbJabatan: s.kasubbagKeuangan.jabatan,
        sigKbNama: s.kasubbagKeuangan.nama,
        sigKbPangkat: s.kasubbagKeuangan.pangkat,
        sigKbNip: s.kasubbagKeuangan.nip,
        sigSkLabelAtas: s.sekretaris.labelAtas,
        sigSkJabatan: s.sekretaris.jabatan,
        sigSkNama: s.sekretaris.nama,
        sigSkPangkat: s.sekretaris.pangkat,
        sigSkNip: s.sekretaris.nip
    };
    Object.keys(map).forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = map[id];
    });
    renderSignatoriesPreview();
}

function readSignatoriesForm() {
    var val = function (id) {
        var el = document.getElementById(id);
        return el ? String(el.value || '').trim() : '';
    };
    var formatPreviewNip = function (raw) {
        if (!raw) return '';
        if (/^nip\.?\s*/i.test(raw)) {
            var rest = raw.replace(/^nip\.?\s*/i, '').trim();
            return rest ? ('NIP. ' + rest) : '';
        }
        return 'NIP. ' + raw;
    };
    return {
        pengelolaGaji: {
            jabatan: val('sigPgJabatan') || 'PENGELOLA GAJI',
            nama: val('sigPgNama'),
            pangkat: val('sigPgPangkat'),
            nip: formatPreviewNip(val('sigPgNip'))
        },
        kasubbagKeuangan: {
            jabatan: val('sigKbJabatan') || 'KASUBBAG KEUANGAN',
            nama: val('sigKbNama'),
            pangkat: val('sigKbPangkat'),
            nip: formatPreviewNip(val('sigKbNip'))
        },
        sekretaris: {
            labelAtas: val('sigSkLabelAtas') || 'MENGETAHUI',
            jabatan: val('sigSkJabatan') || 'SEKRETARIS',
            nama: val('sigSkNama'),
            pangkat: val('sigSkPangkat'),
            nip: formatPreviewNip(val('sigSkNip'))
        }
    };
}

function renderSignatoriesPreview() {
    var box = document.getElementById('signatoriesPreviewBox');
    if (!box) return;
    try {
        var draft = readSignatoriesForm();
        var tglUpper = typeof formatTanggalIndonesiaUpper === 'function'
            ? formatTanggalIndonesiaUpper(new Date())
            : new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase();
        box.innerHTML = buildOfficialSignatureHtml(tglUpper, draft);
    } catch (err) {
        console.warn('renderSignatoriesPreview warning:', err);
    }
}

function loadSignatoriesPage(showNotice) {
    if (!SESSION || !SESSION.token) return;
    fillSignatoriesForm(OFFICIAL_SIGNATORIES);
    updateSignatoriesUpdatedBadge(OFFICIAL_SIGNATORIES_UPDATED_AT);
    showLoading();
    google.script.run
        .withSuccessHandler(function (res) {
            hideLoading();
            if (handleUnauthorized(res)) return;
            if (res && res.status === 'success' && res.data) {
                applyOfficialSignatories(res.data, res.updatedAt);
                fillSignatoriesForm(OFFICIAL_SIGNATORIES);
                updateSignatoriesUpdatedBadge(res.updatedAt);
                if (showNotice) showToast('Data pejabat penandatangan disinkronkan dari server.', 'info');
            } else {
                showToast((res && res.message) || 'Menggunakan data pejabat saat ini.', 'warning');
            }
        })
        .withFailureHandler(function (err) {
            hideLoading();
            showToast('Gagal memuat pengaturan pejabat: ' + err.message, 'error');
        })
        .getSignatories(SESSION.token);
}

function resetDefaultSignatories() {
    fillSignatoriesForm(DEFAULT_OFFICIAL_SIGNATORIES);
    showToast('Formulir diisi ulang dengan pejabat default. Klik "Simpan Perubahan" untuk menyimpan permanen.', 'info');
}

function handleSaveSignatories(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!SESSION || SESSION.role !== 'admin') {
        showToast('Akses ditolak. Hanya admin yang dapat menyimpan pengaturan ini.', 'error');
        return;
    }
    var payload = readSignatoriesForm();
    if (!payload.pengelolaGaji.nama || !payload.kasubbagKeuangan.nama || !payload.sekretaris.nama) {
        showToast('Nama lengkap ketiga pejabat penandatangan wajib diisi.', 'error');
        return;
    }

    var btn = document.getElementById('saveSigBtn');
    if (btn) btn.disabled = true;
    showLoading();
    google.script.run
        .withSuccessHandler(function (res) {
            hideLoading();
            if (btn) btn.disabled = false;
            if (handleUnauthorized(res)) return;
            if (res && res.status === 'success') {
                applyOfficialSignatories(res.data || payload, res.updatedAt);
                fillSignatoriesForm(OFFICIAL_SIGNATORIES);
                updateSignatoriesUpdatedBadge(res.updatedAt);
                showToast(res.message || 'Pengaturan pejabat penandatangan berhasil disimpan.', 'success');
            } else {
                showToast((res && res.message) || 'Gagal menyimpan pengaturan pejabat.', 'error');
            }
        })
        .withFailureHandler(function (err) {
            hideLoading();
            if (btn) btn.disabled = false;
            showToast('Gagal menyimpan pengaturan pejabat: ' + err.message, 'error');
        })
        .saveSignatories(SESSION.token, payload);
}


// ============================================================
// INIT (Termasuk Auto-Track dari QR Code Resi ?track=ID)
// ============================================================
function openTrackFromQrParam(trackId) {
    if (!trackId) return false;
    showPublicSearch();
    var inp = document.getElementById('publicSearchInput');
    if (inp) inp.value = String(trackId).trim();
    handlePublicSearch();
    return true;
}

document.addEventListener('DOMContentLoaded', function () {
    var startedQrTrack = false;
    try {
        var qsTrack = new URLSearchParams(window.location.search).get('track');
        if (qsTrack) {
            startedQrTrack = openTrackFromQrParam(qsTrack);
        }
    } catch (e) { /* abaikan */ }

    if (!startedQrTrack && typeof google !== 'undefined' && google.script && google.script.url && google.script.url.getLocation) {
        google.script.url.getLocation(function (location) {
            var t = location && location.parameter && location.parameter.track;
            if (t) {
                openTrackFromQrParam(t);
            } else {
                tryResumeSession();
            }
        });
    } else if (!startedQrTrack) {
        tryResumeSession();
    }

    // Daftarkan PWA Service Worker hanya saat berjalan di hosting web (Vercel)
    if (!IS_GAS_NATIVE && 'serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(function () { /* abaikan bila tidak didukung */ });
    }
});
