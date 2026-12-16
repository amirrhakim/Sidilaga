// ============================================================
// DROPDOWNS
// ============================================================
var satuanKerjaMapGlobal = {};

function populateDropdowns() {
    if (!SESSION || !SESSION.token) return;
    google.script.run
        .withSuccessHandler(function (options) {
            if (handleUnauthorized(options)) return;
            if (!options || options.status === 'error') {
                showToast((options && options.message) || 'Gagal memuat opsi formulir.', 'error');
                return;
            }
            satuanKerjaMapGlobal = options.satuanKerjaMap || {};

            // Populate Satuan Kerja dropdowns
            var skKeys = Object.keys(satuanKerjaMapGlobal);
            ['satuanKerja', 'filterSatuanKerja'].forEach(function (id) {
                var sel = document.getElementById(id);
                if (!sel || sel.options.length > 1) return;
                skKeys.forEach(function (sk) {
                    var opt = document.createElement('option');
                    opt.value = sk; opt.textContent = sk;
                    sel.appendChild(opt);
                });
            });

            window.kabKotaListGlobal = options.kabKotaList || [];
            // Populate full Kab/Kota list for filters
            ['filterKabKota'].forEach(function (id) {
                var sel = document.getElementById(id);
                if (!sel || sel.options.length > 1) return;
                window.kabKotaListGlobal.forEach(function (item) {
                    var opt = document.createElement('option');
                    opt.value = item; opt.textContent = item;
                    sel.appendChild(opt);
                });
            });

            // Populate Kategori Utama dropdowns (Input & Filter)
            window.kategoriLayananMapGlobal = options.kategoriLayananMap || {};
            window.checklistSyaratMapGlobal = options.checklistSyaratMap || {};
            window.webAppUrlGlobal = options.webAppUrl || '';
            if (options.signatories && typeof applyOfficialSignatories === 'function') {
                applyOfficialSignatories(options.signatories, options.signatoriesUpdatedAt);
            }
            var katKeys = Object.keys(window.kategoriLayananMapGlobal);
            ['kategoriUtama', 'filterUrusan'].forEach(function (id) {
                var sel = document.getElementById(id);
                if (!sel || sel.options.length > 1) return;
                katKeys.forEach(function (kat) {
                    var opt = document.createElement('option');
                    opt.value = kat; opt.textContent = kat;
                    sel.appendChild(opt);
                });
            });

            // Populate Operator dropdown
            if (options.operatorList) {
                var opSel = document.getElementById('operator');
                if (opSel && opSel.options.length <= 1) {
                    options.operatorList.forEach(function (item) {
                        var opt = document.createElement('option');
                        opt.value = item; opt.textContent = item;
                        opSel.appendChild(opt);
                    });
                }
            }
            syncOperatorField();
            // Sinkronkan urutan baku tabel wilayah jika Dashboard selesai lebih dulu
            if (lastDashboardStats) {
                renderWilayahTable(lastDashboardStats);
            }
        })
        .withFailureHandler(function (err) { showToast('Gagal memuat dropdown: ' + err.message, 'error'); })
        .getFormOptions(SESSION.token);
}

function isDinasOrUptd(skVal) {
    return skVal === 'Dinas Pendidikan Provinsi Sumatera Utara' ||
        skVal === 'UPTD TIKP Dinas Pendidikan Provinsi Sumatera Utara';
}

// Handle Satuan Kerja change → filter atau sembunyikan Kab/Kota pada form input
function onSatuanKerjaChange() {
    var skVal = document.getElementById('satuanKerja').value;
    var kkSel = document.getElementById('kabKota');
    var kkGroup = document.getElementById('kabKotaGroup');
    kkSel.innerHTML = '<option value="">-- Pilih Kab/Kota --</option>';

    if (isDinasOrUptd(skVal)) {
        if (kkGroup) kkGroup.style.display = 'none';
        kkSel.required = false;
        kkSel.value = '';
        onKabKotaChange();
        return;
    }

    if (kkGroup) kkGroup.style.display = '';
    kkSel.required = true;

    if (skVal && satuanKerjaMapGlobal[skVal]) {
        var kabKotaList = satuanKerjaMapGlobal[skVal];
        kabKotaList.forEach(function (kk) {
            var opt = document.createElement('option');
            opt.value = kk; opt.textContent = kk;
            kkSel.appendChild(opt);
        });
        // Auto-select if only one option
        if (kabKotaList.length === 1) {
            kkSel.value = kabKotaList[0];
            onKabKotaChange();
        } else {
            onKabKotaChange();
        }
    } else {
        onKabKotaChange();
    }
}

var currentSekolahList = [];
var UNIT_KERJA_CUSTOM_VALUE = '__LAINNYA__';

function resetUnitKerjaManual(hideSearch) {
    var searchWrap = document.getElementById('unitKerjaSearchWrap');
    var searchInp = document.getElementById('unitKerjaSearch');
    var manGroup = document.getElementById('unitKerjaManualGroup');
    var manInp = document.getElementById('unitKerjaManual');
    if (searchInp) searchInp.value = '';
    if (searchWrap && hideSearch) searchWrap.style.display = 'none';
    if (manGroup) manGroup.style.display = 'none';
    if (manInp) {
        manInp.value = '';
        manInp.required = false;
    }
}

function renderUnitKerjaOptions(keyword) {
    var ukSel = document.getElementById('unitKerja');
    if (!ukSel) return;
    var prevVal = ukSel.value;
    var q = String(keyword || '').trim().toLowerCase();
    var filtered = q
        ? currentSekolahList.filter(function (sek) { return String(sek).toLowerCase().indexOf(q) !== -1; })
        : currentSekolahList.slice();

    ukSel.innerHTML = '';
    var defOpt = document.createElement('option');
    defOpt.value = '';
    if (q && filtered.length === 0) {
        defOpt.textContent = '-- "' + keyword.trim() + '" tidak ditemukan (pilih opsi isi sendiri di bawah) --';
    } else if (q) {
        defOpt.textContent = '-- Pilih Sekolah (' + filtered.length + ' ditemukan) --';
    } else if (currentSekolahList.length > 0) {
        defOpt.textContent = '-- Pilih Unit Kerja / Sekolah (' + currentSekolahList.length + ' sekolah) --';
    } else {
        defOpt.textContent = '-- Belum ada daftar sekolah (pilih isi sendiri di bawah) --';
    }
    ukSel.appendChild(defOpt);

    filtered.forEach(function (sek) {
        var opt = document.createElement('option');
        opt.value = sek;
        opt.textContent = sek;
        ukSel.appendChild(opt);
    });

    var customOpt = document.createElement('option');
    customOpt.value = UNIT_KERJA_CUSTOM_VALUE;
    customOpt.textContent = '+ Sekolah Tidak Terdaftar (Isi Nama Sekolah Sendiri)';
    ukSel.appendChild(customOpt);

    if (prevVal === UNIT_KERJA_CUSTOM_VALUE) {
        ukSel.value = UNIT_KERJA_CUSTOM_VALUE;
    } else if (prevVal && filtered.indexOf(prevVal) !== -1) {
        ukSel.value = prevVal;
    } else if (q && filtered.length === 1) {
        ukSel.value = filtered[0];
    } else {
        ukSel.value = '';
    }
    onUnitKerjaChange();
}

function filterUnitKerjaOptions() {
    var searchInp = document.getElementById('unitKerjaSearch');
    renderUnitKerjaOptions(searchInp ? searchInp.value : '');
}

function onUnitKerjaChange() {
    var ukSel = document.getElementById('unitKerja');
    var manGroup = document.getElementById('unitKerjaManualGroup');
    var manInp = document.getElementById('unitKerjaManual');
    var searchInp = document.getElementById('unitKerjaSearch');
    if (!ukSel || !manGroup || !manInp) return;

    if (ukSel.value === UNIT_KERJA_CUSTOM_VALUE) {
        manGroup.style.display = 'block';
        manInp.required = true;
        if (!manInp.value.trim() && searchInp && searchInp.value.trim()) {
            manInp.value = searchInp.value.trim();
        }
        manInp.focus();
    } else {
        manGroup.style.display = 'none';
        manInp.required = false;
        manInp.value = '';
    }
}

// Handle Kab/Kota change → fetch Sekolah list
function onKabKotaChange() {
    var kkVal = document.getElementById('kabKota').value;
    var skVal = document.getElementById('satuanKerja').value;
    var ukSel = document.getElementById('unitKerja');
    var searchWrap = document.getElementById('unitKerjaSearchWrap');

    currentSekolahList = [];
    resetUnitKerjaManual(true);
    ukSel.innerHTML = '<option value="">-- Memuat Data... --</option>';
    ukSel.disabled = true;

    var isInternal = document.getElementById('isPegawaiInternal') ? document.getElementById('isPegawaiInternal').checked : false;

    // Khusus Dinas Pendidikan Provsu / UPTD TIKP / Pegawai Internal Cabdis
    if (isDinasOrUptd(skVal) || isInternal) {
        var defaultVal = isDinasOrUptd(skVal) ? skVal : ('Kantor ' + (skVal || 'Cabang Dinas'));
        var defaultText = defaultVal;

        ukSel.innerHTML = '<option value="' + escapeHtml(defaultVal) + '">' + escapeHtml(defaultText) + '</option>';
        ukSel.value = defaultVal;
        ukSel.disabled = false;
        return;
    }

    if (!kkVal) {
        ukSel.innerHTML = '<option value="">-- Pilih Unit Kerja --</option>';
        ukSel.disabled = false;
        return;
    }

    var reqId = ++sekolahReqSeq;
    google.script.run
        .withSuccessHandler(function (sekolahList) {
            if (reqId !== sekolahReqSeq) return; // Abaikan respons lama jika Kab/Kota sudah berubah
            try {
                ukSel.disabled = false;
                currentSekolahList = Array.isArray(sekolahList) ? sekolahList.slice().sort() : [];
                if (searchWrap) searchWrap.style.display = 'block';
                renderUnitKerjaOptions('');
                applyPendingUnitKerjaSelection();
            } catch (e) {
                ukSel.innerHTML = '<option value="">-- Gagal Merender Data Sekolah --</option><option value="' + UNIT_KERJA_CUSTOM_VALUE + '">+ Sekolah Tidak Terdaftar (Isi Nama Sekolah Sendiri)</option>';
                ukSel.disabled = false;
            }
        })
        .withFailureHandler(function (err) {
            if (reqId !== sekolahReqSeq) return;
            ukSel.innerHTML = '<option value="">-- Koneksi ke Server Gagal --</option><option value="' + UNIT_KERJA_CUSTOM_VALUE + '">+ Sekolah Tidak Terdaftar (Isi Nama Sekolah Sendiri)</option>';
            ukSel.disabled = false;
        })
        .getSekolahByKabKota(SESSION.token, kkVal);
}

function onPegawaiInternalChange() {
    // Trigger the regular change handler which now elegantly respects the checkbox
    onKabKotaChange();
}

function onKategoriUtamaChange() {
    var kat = document.getElementById('kategoriUtama').value;
    var urusanSel = document.getElementById('urusan');
    urusanSel.innerHTML = '<option value="">-- Pilih Jenis Layanan --</option>';
    var list = (window.kategoriLayananMapGlobal && window.kategoriLayananMapGlobal[kat]) ? window.kategoriLayananMapGlobal[kat] : [];
    list.forEach(function (item) {
        var opt = document.createElement('option');
        opt.value = item.nama;
        opt.textContent = item.nama;
        opt.dataset.skpp = item.skpp ? 'true' : 'false';
        urusanSel.appendChild(opt);
    });
    onJenisLayananChange();
}



function onJenisLayananChange() {
    var urusanSel = document.getElementById('urusan');
    var selectedOpt = urusanSel.options[urusanSel.selectedIndex];
    var urusanVal = urusanSel ? String(urusanSel.value || '') : '';
    var needSkpp = selectedOpt && selectedOpt.dataset.skpp === 'true';
    var isMeninggal = /meninggal|tewas|wafat|janda|duda|ahli waris/i.test(urusanVal);

    document.getElementById('tglSkppGroup').style.display = needSkpp ? '' : 'none';
    document.getElementById('noSkppGroup').style.display = needSkpp ? '' : 'none';
    var pensiunGroup = document.getElementById('pensiunSampaiGroup');
    if (pensiunGroup) pensiunGroup.style.display = needSkpp ? '' : 'none';
    var stsGroup = document.getElementById('inputStsGroup');
    if (stsGroup) stsGroup.style.display = needSkpp ? '' : 'none';
    var ahliWarisGroup = document.getElementById('ahliWarisGroup');
    if (ahliWarisGroup) ahliWarisGroup.style.display = isMeninggal ? '' : 'none';

    if (!needSkpp) {
        document.getElementById('tglSkpp').value = '';
        document.getElementById('noSkpp').value = '';
        if (document.getElementById('tmtPensiun')) document.getElementById('tmtPensiun').value = '';
        if (document.getElementById('adaKelebihanBayar')) {
            document.getElementById('adaKelebihanBayar').value = 'Tidak';
            toggleStsFields('input');
        }
    }
    if (!isMeninggal && document.getElementById('namaAhliWaris')) {
        document.getElementById('namaAhliWaris').value = '';
    }

    var ketEl = document.getElementById('keteranganInput');
    if (ketEl) {
        if (isMeninggal) {
            ketEl.placeholder = 'Contoh: Hubungan ahli waris, tanggal meninggal, nomor surat kematian, atau catatan khusus lainnya';
        } else if (needSkpp) {
            ketEl.placeholder = 'Contoh: Nomor SK Pensiun/Mutasi, instansi tujuan, atau catatan khusus SKPP lainnya';
        } else {
            ketEl.placeholder = 'Catatan tambahan berkas, mis. nama ahli waris, terhitung mulai tanggal dd/mm/yyyy diberikan pensiun, atau keterangan khusus lainnya';
        }
    }
    renderSopChecklist('inputChecklistList', 'inputChecklistGroup', urusanVal, []);
    renderNipBanners();
}

// ============================================================
// SMART NIP: VALIDASI STRUKTUR, AUTO-FILL RIWAYAT & ANTI DUPLIKAT
// ============================================================
var nipLookupCache = {};
var currentNipLookupData = null;
var currentExactDuplicate = null;
var nipLookupSeq = 0;
var nipLookupDebounceTimer = null;
var pendingAutoFillUnitKerja = '';

function validateNipStructure(nip18) {
    var digits = String(nip18 || '').replace(/\D/g, '');
    if (digits.length !== 18) return { valid: false, warnings: ['NIP harus tepat 18 digit angka.'], birthText: '', genderText: '' };

    var warnings = [];
    var yyyy = parseInt(digits.slice(0, 4), 10);
    var mm = parseInt(digits.slice(4, 6), 10);
    var dd = parseInt(digits.slice(6, 8), 10);
    var genderDigit = digits.charAt(14);
    var currentYear = new Date().getFullYear();

    var birthText = '';
    var validBirth = false;
    if (yyyy < 1940 || yyyy > currentYear - 17) {
        warnings.push('Tahun lahir pada NIP (' + yyyy + ') tampak tidak wajar');
    } else if (mm < 1 || mm > 12) {
        warnings.push('Bulan lahir pada NIP (' + digits.slice(4, 6) + ') harus antara 01–12');
    } else {
        var dt = new Date(yyyy, mm - 1, dd);
        if (dt.getFullYear() !== yyyy || dt.getMonth() !== (mm - 1) || dt.getDate() !== dd) {
            warnings.push('Tanggal lahir pada NIP (' + dd + '/' + mm + '/' + yyyy + ') tidak valid di kalender');
        } else {
            validBirth = true;
            birthText = dd + ' ' + NAMA_BULAN_SHORT[mm - 1] + ' ' + yyyy;
        }
    }

    var genderText = '';
    if (genderDigit === '1') {
        genderText = 'Laki-laki';
    } else if (genderDigit === '2') {
        genderText = 'Perempuan';
    } else {
        warnings.push('Digit ke-15 (jenis kelamin: "' + genderDigit + '") harus 1 (Laki-laki) atau 2 (Perempuan)');
    }

    return {
        valid: warnings.length === 0 && validBirth,
        warnings: warnings,
        birthText: birthText,
        genderText: genderText
    };
}

function clearNipHelpers() {
    currentNipLookupData = null;
    currentExactDuplicate = null;
    pendingAutoFillUnitKerja = '';
    var hint = document.getElementById('nipStructureHint');
    var af = document.getElementById('nipAutofillBanner');
    var dup = document.getElementById('nipDuplicateBanner');
    if (hint) { hint.style.display = 'none'; hint.innerHTML = ''; }
    if (af) { af.style.display = 'none'; af.innerHTML = ''; }
    if (dup) { dup.style.display = 'none'; dup.innerHTML = ''; }
}

function buildLocalNipLookup(nip18) {
    if (!Array.isArray(allData) || allData.length === 0) return null;
    var matches = [];
    var nowMs = Date.now();
    allData.forEach(function (item) {
        if (String(item.nip || '').replace(/\D/g, '') === nip18) {
            var daysAgo = 9999;
            var dt = parseTimestampDate(item.timestamp);
            if (dt && !isNaN(dt.getTime())) {
                daysAgo = Math.max(0, Math.floor((nowMs - dt.getTime()) / (1000 * 60 * 60 * 24)));
            }
            matches.push({ item: item, daysAgo: daysAgo });
        }
    });
    if (matches.length === 0) return null;
    var latest = matches[0].item;
    return {
        status: 'success',
        found: true,
        latestProfile: {
            namaPemohon: latest.namaPemohon || '',
            nip: nip18,
            statusPegawai: latest.statusPegawai || '',
            jabatan: latest.jabatan || '',
            satuanKerja: latest.satuanKerja || '',
            kabKota: latest.kabKota || '',
            unitKerja: latest.unitKerja || '',
            noHp: latest.noHp || ''
        },
        recentRecords: matches.slice(0, 8).map(function (m) {
            return {
                id: m.item.id || '',
                timestamp: m.item.timestamp || '',
                daysAgo: m.daysAgo,
                kategoriUtama: m.item.kategoriUtama || '',
                urusan: m.item.urusan || '',
                status: m.item.status || 'Menunggu Verifikasi',
                noSkpp: m.item.noSkpp || '',
                operator: m.item.operator || ''
            };
        })
    };
}

function onNipInputChange() {
    var nipEl = document.getElementById('nip');
    var hintEl = document.getElementById('nipStructureHint');
    if (!nipEl) return;

    var clean = String(nipEl.value || '').replace(/\D/g, '').slice(0, 18);
    if (nipEl.value !== clean) nipEl.value = clean;

    if (clean.length === 0) {
        clearNipHelpers();
        return;
    }

    if (clean.length < 18) {
        currentNipLookupData = null;
        currentExactDuplicate = null;
        var af = document.getElementById('nipAutofillBanner');
        var dup = document.getElementById('nipDuplicateBanner');
        if (af) af.style.display = 'none';
        if (dup) dup.style.display = 'none';
        if (hintEl) {
            hintEl.className = 'nip-feedback info';
            hintEl.style.display = 'block';
            hintEl.textContent = clean.length + ' / 18 digit angka';
        }
        return;
    }

    // 1. Validasi cerdas 18 digit NIP (Tgl Lahir & Jenis Kelamin)
    var check = validateNipStructure(clean);
    if (hintEl) {
        hintEl.style.display = 'block';
        if (check.valid) {
            hintEl.className = 'nip-feedback ok';
            hintEl.innerHTML = '✓ <strong>Struktur NIP valid</strong> · Tgl Lahir: <strong>' + escapeHtml(check.birthText) + '</strong> · ' + escapeHtml(check.genderText);
        } else {
            hintEl.className = 'nip-feedback warn';
            hintEl.innerHTML = '⚠️ <strong>Periksa kembali NIP:</strong> ' + escapeHtml(check.warnings.join('; '));
        }
    }

    // 2. Cek riwayat NIP (Auto-Fill & Anti-Duplikat)
    if (nipLookupCache[clean]) {
        currentNipLookupData = nipLookupCache[clean];
        renderNipBanners();
        return;
    }

    // Tampilkan hasil lokal dulu (instan jika allData sudah termuat)
    var localHit = buildLocalNipLookup(clean);
    if (localHit) {
        currentNipLookupData = localHit;
        renderNipBanners();
    }

    // Lalu ambil data lengkap terbaru dari server (debounced)
    if (nipLookupDebounceTimer) clearTimeout(nipLookupDebounceTimer);
    var reqId = ++nipLookupSeq;
    nipLookupDebounceTimer = setTimeout(function () {
        if (!SESSION || !SESSION.token) return;
        google.script.run
            .withSuccessHandler(function (res) {
                if (reqId !== nipLookupSeq) return;
                if (!res || res.status !== 'success') return;
                nipLookupCache[clean] = res;
                currentNipLookupData = res;
                renderNipBanners();
            })
            .withFailureHandler(function () { /* Diamkan agar tidak mengganggu input jika offline/GAS lama */ })
            .lookupNipInfo(SESSION.token, clean);
    }, 250);
}

function renderNipBanners() {
    var afEl = document.getElementById('nipAutofillBanner');
    var dupEl = document.getElementById('nipDuplicateBanner');
    currentExactDuplicate = null;

    if (!currentNipLookupData || !currentNipLookupData.found) {
        if (afEl) afEl.style.display = 'none';
        if (dupEl) dupEl.style.display = 'none';
        return;
    }

    // Banner Auto-Fill Identitas dari Riwayat NIP
    var prof = currentNipLookupData.latestProfile;
    if (afEl && prof) {
        afEl.style.display = 'block';
        afEl.innerHTML = '<div class="nip-autofill-card">' +
            '<div>' +
            '<div style="font-weight:700;color:var(--accent-blue);margin-bottom:2px;">👤 Riwayat Pegawai Ditemukan di SIDILAGA</div>' +
            '<div style="color:var(--text-secondary);"><strong>' + escapeHtml(prof.namaPemohon) + '</strong>' +
            (prof.statusPegawai ? ' (' + escapeHtml(prof.statusPegawai) + ')' : '') +
            (prof.jabatan ? ' · ' + escapeHtml(prof.jabatan) : '') +
            (prof.unitKerja ? '<br>' + escapeHtml(prof.unitKerja) + (prof.kabKota && prof.kabKota !== '-' ? ' — ' + escapeHtml(prof.kabKota) : '') : '') +
            '</div></div>' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="applyNipAutofill()" style="white-space:nowrap;">' +
            '<span class="material-icons-round" style="font-size:15px;">auto_fix_high</span> Isi Otomatis Data Pegawai</button>' +
            '</div>';
    }

    // Banner Deteksi Berkas Ganda (Anti Double-Input)
    var records = Array.isArray(currentNipLookupData.recentRecords) ? currentNipLookupData.recentRecords : [];
    var selectedUrusan = document.getElementById('urusan') ? String(document.getElementById('urusan').value || '').trim() : '';
    var exactDup = null;
    var activeOthers = [];

    records.forEach(function (r) {
        var isSameUrusan = selectedUrusan && String(r.urusan || '').trim().toLowerCase() === selectedUrusan.toLowerCase();
        var isActive = String(r.status || '').trim().toLowerCase() !== 'selesai';
        var isRecent = (typeof r.daysAgo === 'number' && r.daysAgo <= 30);

        if (isSameUrusan && (isActive || isRecent)) {
            if (!exactDup) exactDup = r;
        } else if (isActive) {
            activeOthers.push(r);
        }
    });

    currentExactDuplicate = exactDup;

    if (dupEl) {
        if (exactDup) {
            dupEl.style.display = 'block';
            dupEl.innerHTML = '<div class="nip-duplicate-card">' +
                '<div style="font-weight:700;margin-bottom:3px;">⚠️ Peringatan Potensi Berkas Ganda (Anti Double-Input)</div>' +
                '<div>NIP ini sudah tercatat mengajukan layanan <strong>' + escapeHtml(exactDup.urusan) + '</strong> ' +
                '(ID: <strong>' + escapeHtml(exactDup.id) + '</strong> · Tanggal: ' + escapeHtml(exactDup.timestamp) +
                ' · Status: <strong>' + escapeHtml(exactDup.status) + '</strong>). Pastikan berkas ini bukan pengajuan ganda sebelum menyimpan.</div>' +
                '</div>';
        } else if (activeOthers.length > 0) {
            var top = activeOthers[0];
            dupEl.style.display = 'block';
            dupEl.innerHTML = '<div class="nip-duplicate-card" style="background:rgba(245,158,11,0.08);border-color:rgba(245,158,11,0.35);color:#92400e;">' +
                '<div style="font-weight:700;margin-bottom:2px;">ℹ️ Info Berkas Aktif Lainnya untuk NIP Ini</div>' +
                '<div>Terdapat ' + activeOthers.length + ' berkas belum selesai: <strong>' + escapeHtml(top.urusan) + '</strong> ' +
                '(ID: <strong>' + escapeHtml(top.id) + '</strong> · ' + escapeHtml(top.timestamp) + ' · Status: <strong>' + escapeHtml(top.status) + '</strong>).</div>' +
                '</div>';
        } else {
            dupEl.style.display = 'none';
            dupEl.innerHTML = '';
        }
    }
}

function applyPendingUnitKerjaSelection() {
    if (!pendingAutoFillUnitKerja) return;
    var targetUnit = pendingAutoFillUnitKerja;
    pendingAutoFillUnitKerja = '';

    var ukSel = document.getElementById('unitKerja');
    var manInp = document.getElementById('unitKerjaManual');
    if (!ukSel) return;

    var matched = currentSekolahList.find(function (s) {
        return String(s).trim().toLowerCase() === targetUnit.toLowerCase();
    });
    if (matched) {
        ukSel.value = matched;
        onUnitKerjaChange();
    } else {
        ukSel.value = UNIT_KERJA_CUSTOM_VALUE;
        onUnitKerjaChange();
        if (manInp) manInp.value = targetUnit;
    }
}

function applyNipAutofill() {
    if (!currentNipLookupData || !currentNipLookupData.latestProfile) return;
    var p = currentNipLookupData.latestProfile;

    if (p.namaPemohon && document.getElementById('namaPemohon')) document.getElementById('namaPemohon').value = p.namaPemohon;
    if (p.statusPegawai && document.getElementById('statusPegawai')) document.getElementById('statusPegawai').value = p.statusPegawai;
    if (p.jabatan && document.getElementById('jabatan')) document.getElementById('jabatan').value = p.jabatan;
    if (p.noHp && document.getElementById('noHp')) document.getElementById('noHp').value = p.noHp;

    var skSel = document.getElementById('satuanKerja');
    var kkSel = document.getElementById('kabKota');
    var chkInternal = document.getElementById('isPegawaiInternal');

    if (skSel && p.satuanKerja) {
        var skExists = Array.from(skSel.options).some(function (o) { return o.value === p.satuanKerja; });
        if (skExists) {
            var isInternalCabdis = /^kantor\s+/i.test(String(p.unitKerja || '').trim());
            if (chkInternal) chkInternal.checked = isInternalCabdis;

            var alreadySameArea = (skSel.value === p.satuanKerja) &&
                (isDinasOrUptd(p.satuanKerja) || (kkSel && kkSel.value === p.kabKota));

            if (!isDinasOrUptd(p.satuanKerja) && !isInternalCabdis && p.unitKerja && p.unitKerja !== '-') {
                pendingAutoFillUnitKerja = p.unitKerja;
            } else {
                pendingAutoFillUnitKerja = '';
            }

            if (alreadySameArea && !isDinasOrUptd(p.satuanKerja) && !isInternalCabdis && currentSekolahList.length > 0) {
                applyPendingUnitKerjaSelection();
            } else {
                skSel.value = p.satuanKerja;
                onSatuanKerjaChange();
                if (!isDinasOrUptd(p.satuanKerja) && kkSel && p.kabKota) {
                    var kkExists = Array.from(kkSel.options).some(function (o) { return o.value === p.kabKota; });
                    if (kkExists) {
                        kkSel.value = p.kabKota;
                        onKabKotaChange();
                    }
                }
            }
        }
    }

    showToast('Identitas pegawai diisi otomatis dari riwayat SIDILAGA.', 'success');
}

function composeInputKeterangan() {
    var parts = [];
    var ahliWarisGroup = document.getElementById('ahliWarisGroup');
    var ahliWarisInp = document.getElementById('namaAhliWaris');
    if (ahliWarisGroup && ahliWarisGroup.style.display !== 'none' && ahliWarisInp && ahliWarisInp.value.trim()) {
        parts.push('Ahli Waris: ' + ahliWarisInp.value.trim());
    }

    var pensiunGroup = document.getElementById('pensiunSampaiGroup');
    var tmtInp = document.getElementById('tmtPensiun');
    if (pensiunGroup && pensiunGroup.style.display !== 'none' && tmtInp && tmtInp.value.trim()) {
        parts.push('Terhitung mulai tanggal ' + formatDateToId(tmtInp.value.trim(), false) + ' diberikan pensiun');
    }

    var ketInp = document.getElementById('keteranganInput');
    var manualKet = ketInp ? ketInp.value.trim() : '';
    if (manualKet) {
        parts.push(manualKet);
    }
    return parts.join(' | ');
}

// ============================================================
// SUBMIT DATA
// ============================================================
function handleSubmit(e) {
    e.preventDefault();
    var form = document.getElementById('inputForm');
    var submitBtn = document.getElementById('submitBtn');
    var ukSel = document.getElementById('unitKerja');

    if (ukSel && ukSel.disabled) {
        showToast('Daftar sekolah masih dimuat. Tunggu sebentar sebelum menyimpan.', 'warning');
        return;
    }

    var nipDigits = String(document.getElementById('nip').value || '').replace(/\D/g, '');
    if (nipDigits.length !== 18) {
        showToast('NIP harus terdiri dari tepat 18 digit angka.', 'error');
        document.getElementById('nip').focus();
        return;
    }

    var hpRaw = String(document.getElementById('noHp').value || '').trim();
    var hpDigits = hpRaw.replace(/\D/g, '');
    if (hpRaw && hpDigits.length < 9) {
        showToast('No. HP tidak valid (minimal 9 digit angka, atau kosongkan karena opsional).', 'error');
        document.getElementById('noHp').focus();
        return;
    }

    var isCustomSekolah = ukSel && ukSel.value === UNIT_KERJA_CUSTOM_VALUE;
    var finalUnitKerja = ukSel ? String(ukSel.value || '').trim() : '';
    if (isCustomSekolah) {
        var manInp = document.getElementById('unitKerjaManual');
        finalUnitKerja = manInp ? manInp.value.trim() : '';
        if (!finalUnitKerja) {
            showToast('Silakan ketik nama sekolah / unit kerja secara manual.', 'error');
            if (manInp) manInp.focus();
            return;
        }
    }
    if (!finalUnitKerja) {
        showToast('Unit Kerja / Asal Sekolah wajib dipilih atau diisi.', 'error');
        return;
    }

    var tglSkppVal = String(document.getElementById('tglSkpp').value || '').trim();
    if (tglSkppVal && !isValidDateId(tglSkppVal)) {
        showToast('Format Tanggal SKPP harus dd/mm/yyyy yang valid (contoh: 01/12/2026).', 'error');
        document.getElementById('tglSkpp').focus();
        return;
    }
    var tmtPensiunEl = document.getElementById('tmtPensiun');
    var tmtPensiunVal = tmtPensiunEl ? String(tmtPensiunEl.value || '').trim() : '';
    if (tmtPensiunVal && !isValidDateId(tmtPensiunVal)) {
        showToast('Format Terhitung Mulai Tanggal (TMT) Pensiun harus dd/mm/yyyy yang valid (contoh: 01/12/2026).', 'error');
        if (tmtPensiunEl) tmtPensiunEl.focus();
        return;
    }

    var saveMasterChk = document.getElementById('saveSekolahToMaster');
    var formData = {
        kabKota: form.kabKota.value,
        satuanKerja: document.getElementById('satuanKerja').value,
        namaPemohon: document.getElementById('namaPemohon').value.trim(),
        nip: nipDigits,
        statusPegawai: document.getElementById('statusPegawai') ? document.getElementById('statusPegawai').value : '',
        jabatan: document.getElementById('jabatan').value.trim(),
        unitKerja: finalUnitKerja,
        saveSekolahToMaster: Boolean(isCustomSekolah && saveMasterChk && saveMasterChk.checked),
        kategoriUtama: document.getElementById('kategoriUtama').value,
        jenisLayanan: form.urusan.value,
        urusan: form.urusan.value,
        tglSkpp: tglSkppVal,
        noSkpp: document.getElementById('noSkpp').value.trim(),
        noHp: hpRaw,
        keterangan: composeInputKeterangan(),
        adaKelebihanBayar: document.getElementById('adaKelebihanBayar') ? document.getElementById('adaKelebihanBayar').value : 'Tidak',
        nominalKelebihanBayar: document.getElementById('nominalKelebihanBayar') ? document.getElementById('nominalKelebihanBayar').value.trim() : '',
        nomorSts: document.getElementById('nomorSts') ? document.getElementById('nomorSts').value.trim() : '',
        statusSetorSts: document.getElementById('statusSetorSts') ? document.getElementById('statusSetorSts').value : '',
        checklistDokumen: getCheckedSopItems('inputChecklistList'),
        operator: (SESSION.role === 'admin' ? document.getElementById('operator').value : (SESSION.nama || document.getElementById('operator').value))
    };

    var proceedSave = function () {
        var fileInput = document.getElementById('dokumenUpload');
        if (fileInput.files && fileInput.files.length > 0) {
            var file = fileInput.files[0];
            var extM = String(file.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
            var ext = extM ? extM[1] : '';
            if (['pdf', 'jpg', 'jpeg', 'png', 'webp'].indexOf(ext) === -1) {
                showToast('Format file tidak didukung. Unggah file PDF, JPG, PNG, atau WEBP.', 'error');
                return;
            }
            var MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
            if (file.size > MAX_FILE_BYTES) {
                showToast('Ukuran file terlalu besar (maksimal 5 MB). Silakan kompres file terlebih dahulu.', 'error');
                return;
            }
            formData.dokumenName = file.name;

            submitBtn.disabled = true; showLoading();

            var failFileRead = function (msg) {
                hideLoading();
                submitBtn.disabled = false;
                showToast(msg || 'Gagal membaca file dokumen. Pastikan file tidak rusak.', 'error');
            };

            if (file.type && file.type.startsWith('image/')) {
                var reader = new FileReader();
                reader.onerror = function () { failFileRead('Gagal membaca file gambar.'); };
                reader.onload = function (evt) {
                    var img = new Image();
                    img.onerror = function () { failFileRead('File gambar rusak atau format tidak didukung.'); };
                    img.onload = function () {
                        try {
                            var max_w = 1200; var max_h = 1200;
                            var w = img.width; var h = img.height;
                            if (w > max_w) { h *= max_w / w; w = max_w; }
                            if (h > max_h) { w *= max_h / h; h = max_h; }
                            var canvas = document.createElement('canvas');
                            canvas.width = Math.max(1, Math.round(w));
                            canvas.height = Math.max(1, Math.round(h));
                            var ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            formData.dokumenData = canvas.toDataURL('image/jpeg', 0.65);
                            formData.dokumenName = String(file.name).replace(/\.[^.]+$/, '') + '.jpg';
                            sendDataToBackend(formData);
                        } catch (err) {
                            failFileRead('Gagal memproses gambar: ' + err.message);
                        }
                    };
                    img.src = evt.target.result;
                };
                reader.readAsDataURL(file);
            } else {
                var reader2 = new FileReader();
                reader2.onerror = function () { failFileRead('Gagal membaca file PDF.'); };
                reader2.onload = function (evt) {
                    formData.dokumenData = evt.target.result;
                    sendDataToBackend(formData);
                };
                reader2.readAsDataURL(file);
            }
        } else {
            submitBtn.disabled = true; showLoading();
            sendDataToBackend(formData);
        }
    };

    // Jika terdeteksi berkas ganda aktif/terbaru (<=30 hari), minta konfirmasi operator
    if (currentExactDuplicate) {
        var d = currentExactDuplicate;
        openUiDialog({
            tone: 'warning',
            icon: 'warning_amber',
            title: 'Terdeteksi Berkas Serupa — Tetap Simpan?',
            desc: 'NIP ' + nipDigits + ' sudah memiliki berkas "' + d.urusan + '" (ID: ' + d.id + ', Tanggal: ' + d.timestamp + ', Status: ' + d.status + '). Apakah Anda yakin ingin tetap menyimpan pengajuan baru ini?',
            cancelText: 'Periksa Kembali',
            confirmText: 'Ya, Tetap Simpan',
            confirmIcon: 'save',
            confirmClass: 'btn-primary',
            onConfirm: proceedSave
        });
        return;
    }

    proceedSave();
}

function sendDataToBackend(formData) {
    google.script.run
        .withSuccessHandler(function (result) {
            hideLoading(); document.getElementById('submitBtn').disabled = false;
            if (handleUnauthorized(result)) return;
            if (result && result.status === 'success') {
                invalidateClientCache('all');
                // Invalidate cache NIP agar lookup berikutnya memuat berkas terbaru
                if (formData.nip) delete nipLookupCache[formData.nip];

                // Jika sekolah manual baru ditambahkan ke master SEKOLAH, masukkan juga ke list lokal
                if (result.sekolahAddedToMaster && formData.unitKerja && currentSekolahList.indexOf(formData.unitKerja) === -1) {
                    currentSekolahList.push(formData.unitKerja);
                    currentSekolahList.sort();
                }

                var keepChk = document.getElementById('keepWilayahAfterSubmit');
                var shouldKeepWilayah = Boolean(keepChk && keepChk.checked);
                var savedSk = document.getElementById('satuanKerja') ? document.getElementById('satuanKerja').value : '';
                var savedKk = document.getElementById('kabKota') ? document.getElementById('kabKota').value : '';
                var savedInternal = document.getElementById('isPegawaiInternal') ? document.getElementById('isPegawaiInternal').checked : false;
                var savedSekolahList = currentSekolahList.slice();

                var msgExtra = result.sekolahAddedToMaster ? ' · Sekolah baru tersimpan ke master.' : '';
                if (result.uploadWarning) {
                    showToast(result.message + msgExtra, 'warning', 'Tersimpan dengan Peringatan E-Arsip');
                } else {
                    showToast(result.message + msgExtra, 'success');
                }

                document.getElementById('inputForm').reset();
                clearNipHelpers();
                if (document.getElementById('adaKelebihanBayar')) {
                    document.getElementById('adaKelebihanBayar').value = 'Tidak';
                    toggleStsFields('input');
                }

                if (shouldKeepWilayah && savedSk) {
                    if (keepChk) keepChk.checked = true;
                    var skSel = document.getElementById('satuanKerja');
                    var kkSel = document.getElementById('kabKota');
                    var kkGroup = document.getElementById('kabKotaGroup');
                    var chkInt = document.getElementById('isPegawaiInternal');
                    var ukSel = document.getElementById('unitKerja');
                    var searchWrap = document.getElementById('unitKerjaSearchWrap');

                    if (skSel) skSel.value = savedSk;
                    if (chkInt) chkInt.checked = savedInternal;

                    if (isDinasOrUptd(savedSk) || savedInternal) {
                        onSatuanKerjaChange();
                        if (!isDinasOrUptd(savedSk) && kkSel && savedKk) {
                            kkSel.value = savedKk;
                            onKabKotaChange();
                        }
                    } else {
                        // Pulihkan dropdown Kab/Kota & daftar sekolah tanpa refetch ke server
                        if (kkGroup) kkGroup.style.display = '';
                        if (kkSel) {
                            kkSel.required = true;
                            kkSel.innerHTML = '<option value="">-- Pilih Kab/Kota --</option>';
                            (satuanKerjaMapGlobal[savedSk] || []).forEach(function (kk) {
                                var opt = document.createElement('option');
                                opt.value = kk; opt.textContent = kk;
                                kkSel.appendChild(opt);
                            });
                            kkSel.value = savedKk;
                        }
                        currentSekolahList = savedSekolahList;
                        resetUnitKerjaManual(false);
                        if (searchWrap) searchWrap.style.display = 'block';
                        if (ukSel) ukSel.disabled = false;
                        renderUnitKerjaOptions('');
                    }
                } else {
                    onSatuanKerjaChange();
                }

                onKategoriUtamaChange();
                syncOperatorField();

                if (result.receipt) {
                    var rec = result.receipt;
                    openUiDialog({
                        tone: 'success',
                        icon: 'task_alt',
                        title: 'Berkas Berhasil Terdaftar!',
                        desc: 'ID Registrasi: ' + rec.id + ' (' + rec.namaPemohon + ').' + (shouldKeepWilayah ? ' Wilayah kerja dipertahankan untuk input bundel berikutnya.' : '') + ' Anda dapat langsung mencetak Tanda Terima Digital (Resi + QR Code Tracking).',
                        cancelText: 'Tutup',
                        confirmText: 'Cetak Resi (QR)',
                        confirmIcon: 'qr_code_2',
                        confirmClass: 'btn-primary',
                        onConfirm: function () { printDigitalReceipt(rec); }
                    });
                }
            } else {
                showToast((result && result.message) ? result.message : 'Gagal menyimpan data.', 'error');
            }
        })
        .withFailureHandler(function (err) {
            hideLoading(); document.getElementById('submitBtn').disabled = false;
            showToast('Koneksi Gagal: ' + err.message, 'error');
        })
        .submitData(SESSION.token, formData);
}

function resetForm() {
    document.getElementById('inputForm').reset();
    currentSekolahList = [];
    resetUnitKerjaManual(true);
    clearNipHelpers();
    var kkSel = document.getElementById('kabKota');
    var kkGroup = document.getElementById('kabKotaGroup');
    if (kkGroup) kkGroup.style.display = '';
    if (kkSel) {
        kkSel.required = true;
        kkSel.innerHTML = '<option value="">-- Pilih Kab/Kota --</option>';
    }
    var ukSel = document.getElementById('unitKerja');
    if (ukSel) {
        ukSel.disabled = false;
        ukSel.innerHTML = '<option value="">-- Pilih Unit Kerja --</option>';
    }
    if (document.getElementById('tmtPensiun')) document.getElementById('tmtPensiun').value = '';
    if (document.getElementById('namaAhliWaris')) document.getElementById('namaAhliWaris').value = '';
    if (document.getElementById('keteranganInput')) document.getElementById('keteranganInput').value = '';
    if (document.getElementById('adaKelebihanBayar')) {
        document.getElementById('adaKelebihanBayar').value = 'Tidak';
        toggleStsFields('input');
    }
    onKategoriUtamaChange();
    syncOperatorField();
    showToast('Form direset', 'info');
}

