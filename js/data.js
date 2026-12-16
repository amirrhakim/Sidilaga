// ============================================================
// DATA LAYANAN + FILTER
// ============================================================
var activeQuickStatus = '';

function loadData(forceRefresh) {
    if (!forceRefresh && CLIENT_CACHE.data && isCacheFresh(CLIENT_CACHE.dataAt)) {
        allData = CLIENT_CACHE.data.slice();
        clearBatchSelection();
        updateQuickChipCounts();
        applyFilters();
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
            allData = Array.isArray(data) ? data.reverse() : [];
            CLIENT_CACHE.data = allData.slice();
            CLIENT_CACHE.dataAt = Date.now();
            clearBatchSelection();
            updateQuickChipCounts();
            applyFilters();
        })
        .withFailureHandler(function (err) { hideLoading(); showToast('Gagal memuat data: ' + err.message, 'error'); })
        .getAllData(SESSION.token);
}

function updateQuickChipCounts() {
    var cWait = 0, cProc = 0, cRev = 0, cDone = 0, cSla = 0, cSts = 0, cMine = 0;
    var myName = String((SESSION && SESSION.nama) || '').trim().toLowerCase();
    allData.forEach(function (item) {
        var st = item.status || 'Menunggu Verifikasi';
        if (st === 'Menunggu Verifikasi' || st === 'Pending') cWait++;
        else if (st === 'Diproses SIMGAJI') cProc++;
        else if (st === 'Revisi (TMS)' || st === 'Ditolak') cRev++;
        else if (st === 'Selesai' || st === 'Diterima') cDone++;
        if (item.slaLevel === 'peringatan' || item.slaLevel === 'kritis') cSla++;
        if (item.adaKelebihanBayar === 'Ya') cSts++;
        if (myName && String(item.operator || '').trim().toLowerCase().indexOf(myName) !== -1) cMine++;
    });
    var setTxt = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('chipCountAll', allData.length);
    setTxt('chipCountWait', cWait);
    setTxt('chipCountProc', cProc);
    setTxt('chipCountRev', cRev);
    setTxt('chipCountDone', cDone);
    setTxt('chipCountSla', cSla);
    setTxt('chipCountSts', cSts);
    setTxt('chipCountMine', cMine);
}

function selectQuickStatus(btn, statusVal) {
    activeQuickStatus = statusVal;
    document.querySelectorAll('#quickStatusChips .quick-chip').forEach(function (c) {
        c.classList.remove('active');
    });
    if (btn) btn.classList.add('active');
    var filterSlaEl = document.getElementById('filterSla');
    if (statusVal === 'SLA_OVERDUE' && filterSlaEl) {
        filterSlaEl.value = 'overdue';
    } else if (filterSlaEl && statusVal !== 'SLA_OVERDUE') {
        filterSlaEl.value = '';
    }
    applyFilters();
}

function onFilterSatuanKerjaChange() {
    var skVal = document.getElementById('filterSatuanKerja').value;
    var kkSel = document.getElementById('filterKabKota');
    var prevKk = kkSel.value;

    var allowedList = (skVal && satuanKerjaMapGlobal[skVal])
        ? satuanKerjaMapGlobal[skVal]
        : (window.kabKotaListGlobal || []);

    kkSel.innerHTML = '<option value="">' + (skVal ? 'Semua Kab/Kota (' + escapeHtml(skVal) + ')' : 'Semua Kab/Kota') + '</option>';
    allowedList.forEach(function (kk) {
        var opt = document.createElement('option');
        opt.value = kk;
        opt.textContent = kk;
        kkSel.appendChild(opt);
    });

    // Pertahankan pilihan sebelumnya jika masih termasuk dalam Cabdis terpilih
    if (prevKk && allowedList.indexOf(prevKk) !== -1) {
        kkSel.value = prevKk;
    } else {
        kkSel.value = '';
    }
    applyFilters();
}

function toggleFilterBar() {
    var content = document.getElementById('filterBarContent');
    var icon = document.getElementById('filterToggleIcon');
    content.classList.toggle('show');
    icon.classList.toggle('open');
}

function parseTimestampDate(ts) {
    if (!ts) return null;
    var s = String(ts).trim().split(' ')[0];
    var ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymd) return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
    var dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
    var d = new Date(ts);
    return isNaN(d.getTime()) ? null : d;
}

function applyFilters() {
    var keyword = (document.getElementById('filterKeyword').value || '').toLowerCase();
    var satuanKerja = document.getElementById('filterSatuanKerja').value;
    var kabKota = document.getElementById('filterKabKota').value;
    var urusan = document.getElementById('filterUrusan').value;
    var dateFrom = document.getElementById('filterDateFrom').value;
    var dateTo = document.getElementById('filterDateTo').value;
    var slaFilter = document.getElementById('filterSla') ? document.getElementById('filterSla').value : '';

    filteredData = allData.filter(function (item) {
        if (keyword) {
            var matchKeyword = Object.values(item).some(function (v) {
                return String(v).toLowerCase().indexOf(keyword) !== -1;
            });
            if (!matchKeyword) return false;
        }
        if (activeQuickStatus === 'MY_INPUT') {
            var myName = String((SESSION && SESSION.nama) || '').trim().toLowerCase();
            if (!myName || String(item.operator || '').trim().toLowerCase().indexOf(myName) === -1) return false;
        } else if (activeQuickStatus === 'STS_OVERPAY') {
            if (item.adaKelebihanBayar !== 'Ya') return false;
        } else if (activeQuickStatus && activeQuickStatus !== 'SLA_OVERDUE') {
            var st = item.status || 'Menunggu Verifikasi';
            if (activeQuickStatus === 'Menunggu Verifikasi' && st !== 'Menunggu Verifikasi' && st !== 'Pending') return false;
            else if (activeQuickStatus === 'Revisi (TMS)' && st !== 'Revisi (TMS)' && st !== 'Ditolak') return false;
            else if (activeQuickStatus === 'Selesai' && st !== 'Selesai' && st !== 'Diterima') return false;
            else if (activeQuickStatus === 'Diproses SIMGAJI' && st !== 'Diproses SIMGAJI') return false;
        }
        if (satuanKerja && item.satuanKerja !== satuanKerja) return false;
        if (kabKota && item.kabKota !== kabKota) return false;
        if (urusan && item.kategoriUtama !== urusan && item.urusan !== urusan) return false;
        if (slaFilter || activeQuickStatus === 'SLA_OVERDUE') {
            var effSla = slaFilter || 'overdue';
            if (effSla === 'overdue' && item.slaLevel !== 'peringatan' && item.slaLevel !== 'kritis') return false;
            if (effSla === 'peringatan' && item.slaLevel !== 'peringatan') return false;
            if (effSla === 'kritis' && item.slaLevel !== 'kritis') return false;
        }
        if (dateFrom || dateTo) {
            var fromValid = dateFrom && (isValidDateId(dateFrom) || /^\d{4}-\d{2}-\d{2}$/.test(dateFrom));
            var toValid = dateTo && (isValidDateId(dateTo) || /^\d{4}-\d{2}-\d{2}$/.test(dateTo));
            if (fromValid || toValid) {
                var itemDate = parseTimestampDate(item.timestamp);
                if (!itemDate) return false;
                if (fromValid) {
                    var fromDate = parseTimestampDate(dateFrom);
                    if (fromDate && itemDate < fromDate) return false;
                }
                if (toValid) {
                    var toDate = parseTimestampDate(dateTo);
                    if (toDate) {
                        toDate.setHours(23, 59, 59, 999);
                        if (itemDate > toDate) return false;
                    }
                }
            }
        }
        return true;
    });

    renderActiveFilterTags({ keyword: keyword, satuanKerja: satuanKerja, kabKota: kabKota, urusan: urusan, dateFrom: dateFrom, dateTo: dateTo, slaFilter: slaFilter });

    var resultCountEl = document.getElementById('resultCount');
    if (keyword || satuanKerja || kabKota || urusan || dateFrom || dateTo || slaFilter || activeQuickStatus) {
        resultCountEl.style.display = 'flex';
        document.getElementById('resultCountNum').textContent = filteredData.length;
        document.getElementById('resultCountTotal').textContent = allData.length;
    } else {
        resultCountEl.style.display = 'none';
    }

    if (selectedBatchIds.size > 0) {
        var visibleIds = new Set(filteredData.map(function (it) { return it.id; }));
        selectedBatchIds.forEach(function (id) {
            if (!visibleIds.has(id)) selectedBatchIds.delete(id);
        });
        updateBatchBar();
    }

    currentDataPage = 1;
    renderDataTable();
}

function renderActiveFilterTags(f) {
    var box = document.getElementById('activeFilterTags');
    if (!box) return;
    var tags = [];
    if (f.satuanKerja) tags.push({ label: 'Satker: ' + f.satuanKerja, clear: "clearSingleFilter('satker')" });
    if (f.kabKota) tags.push({ label: 'Kab/Kota: ' + f.kabKota, clear: "clearSingleFilter('kab')" });
    if (f.urusan) tags.push({ label: 'Kategori: ' + f.urusan, clear: "clearSingleFilter('urusan')" });
    if (f.slaFilter) tags.push({ label: 'SLA: ' + f.slaFilter, clear: "clearSingleFilter('sla')" });
    if (f.dateFrom || f.dateTo) tags.push({ label: 'Tanggal: ' + (f.dateFrom || '...') + ' s/d ' + (f.dateTo || '...'), clear: "clearSingleFilter('date')" });

    if (tags.length === 0) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    box.style.display = 'flex';
    box.innerHTML = tags.map(function (t) {
        return '<span class="active-tag">' + escapeHtml(t.label) + '<button type="button" onclick="' + t.clear + '">&times;</button></span>';
    }).join('') + '<button type="button" class="btn btn-secondary btn-sm" style="padding:3px 10px;font-size:11px;" onclick="resetFilters()">Reset Semua</button>';
}

function clearSingleFilter(type) {
    if (type === 'satker') { document.getElementById('filterSatuanKerja').value = ''; onFilterSatuanKerjaChange(); return; }
    if (type === 'kab') document.getElementById('filterKabKota').value = '';
    if (type === 'urusan') document.getElementById('filterUrusan').value = '';
    if (type === 'sla') {
        if (document.getElementById('filterSla')) document.getElementById('filterSla').value = '';
        if (activeQuickStatus === 'SLA_OVERDUE') {
            var allBtn = document.querySelector('#quickStatusChips .quick-chip[data-status=""]');
            selectQuickStatus(allBtn, '');
            return;
        }
    }
    if (type === 'date') {
        document.getElementById('filterDateFrom').value = '';
        document.getElementById('filterDateTo').value = '';
    }
    applyFilters();
}

function resetFilters() {
    document.getElementById('filterKeyword').value = '';
    document.getElementById('filterSatuanKerja').value = '';
    document.getElementById('filterUrusan').value = '';
    document.getElementById('filterDateFrom').value = '';
    document.getElementById('filterDateTo').value = '';
    if (document.getElementById('filterSla')) document.getElementById('filterSla').value = '';
    activeQuickStatus = '';
    document.querySelectorAll('#quickStatusChips .quick-chip').forEach(function (c) {
        c.classList.toggle('active', c.dataset.status === '');
    });
    onFilterSatuanKerjaChange();
    showToast('Semua filter direset', 'info');
}

function exportFilteredExcel() {
    if (!filteredData || filteredData.length === 0) {
        showToast('Tidak ada data untuk diekspor.', 'error');
        return;
    }
    if (typeof XLSX === 'undefined') {
        showToast('Pustaka Excel (SheetJS) belum termuat. Muat ulang halaman.', 'error');
        return;
    }
    var headers = ['NO', 'ID_Registrasi', 'Timestamp', 'NIP', 'Nama_Pegawai', 'Status_Pegawai', 'Jabatan', 'Satuan_Kerja', 'Kab_Kota', 'Asal_Sekolah_Unit', 'No_HP', 'Kategori_Utama', 'Jenis_Layanan', 'Status', 'Tgl_SKPP', 'No_SKPP', 'Kelebihan_Bayar', 'Nominal_Kelebihan_Bayar', 'Nomor_STS', 'Status_Setor_STS', 'Keterangan', 'Operator'];
    var aoa = [headers];
    filteredData.forEach(function (item, idx) {
        aoa.push([
            idx + 1,
            sanitizeExcelCell(item.id || ''),
            sanitizeExcelCell(formatDateToId(item.timestamp, true) || ''),
            String(item.nip || ''),
            sanitizeExcelCell(item.namaPemohon || ''),
            sanitizeExcelCell(item.statusPegawai || ''),
            sanitizeExcelCell(item.jabatan || ''),
            sanitizeExcelCell(item.satuanKerja || ''),
            sanitizeExcelCell(item.kabKota || ''),
            sanitizeExcelCell(item.unitKerja || ''),
            String(item.noHp || ''),
            sanitizeExcelCell(item.kategoriUtama || ''),
            sanitizeExcelCell(item.urusan || ''),
            sanitizeExcelCell(item.status || ''),
            sanitizeExcelCell(formatDateToId(item.tglSkpp, false) || ''),
            sanitizeExcelCell(item.noSkpp || ''),
            sanitizeExcelCell(item.adaKelebihanBayar || 'Tidak'),
            item.adaKelebihanBayar === 'Ya' ? (item.nominalKelebihanBayar || 0) : '',
            sanitizeExcelCell(item.nomorSts || ''),
            sanitizeExcelCell(item.statusSetorSts || ''),
            sanitizeExcelCell(item.keterangan || ''),
            sanitizeExcelCell(item.operator || '')
        ]);
    });
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    // Pastikan NIP (kolom D / index 3) dan No_HP (kolom K / index 10) bertipe teks murni
    for (var r = 1; r < aoa.length; r++) {
        var nipRef = XLSX.utils.encode_cell({ r: r, c: 3 });
        if (ws[nipRef]) { ws[nipRef].t = 's'; ws[nipRef].z = '@'; }
        var hpRef = XLSX.utils.encode_cell({ r: r, c: 10 });
        if (ws[hpRef]) { ws[hpRef].t = 's'; ws[hpRef].z = '@'; }
    }
    ws['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 28 }, { wch: 14 },
        { wch: 18 }, { wch: 26 }, { wch: 22 }, { wch: 30 }, { wch: 16 },
        { wch: 24 }, { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 22 },
        { wch: 16 }, { wch: 20 }, { wch: 22 }, { wch: 16 }, { wch: 28 }, { wch: 22 }
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_Layanan');
    var fname = 'SIDILAGA_Data_Layanan_' + new Date().toISOString().slice(0, 10) + '.xlsx';
    XLSX.writeFile(wb, fname);
    showToast('File Excel (' + filteredData.length + ' data) berhasil diunduh.', 'success');
}

function getUrusanBadgeClass(urusan) {
    var u = String(urusan || '').toLowerCase();
    if (u.indexOf('penghentian') !== -1 || u.indexOf('pensiun') !== -1 || u.indexOf('skpp') !== -1 || u.indexOf('meninggal') !== -1) return 'pensiun';
    if (u.indexOf('perubahan') !== -1 || u.indexOf('kgb') !== -1 || u.indexOf('berkala') !== -1 || u.indexOf('pangkat') !== -1) return 'kgb';
    if (u.indexOf('kekurangan') !== -1 || u.indexOf('susulan') !== -1 || u.indexOf('rapel') !== -1) return 'kp';
    if (u.indexOf('administrasi') !== -1 || u.indexOf('mutasi') !== -1 || u.indexOf('pajak') !== -1) return 'mutasi';
    return 'ptk';
}

var selectedBatchIds = new Set();

function canBatchUpdate() {
    return SESSION.role === 'admin' || SESSION.role === 'staf' || SESSION.role === 'verifikator';
}

function toggleRowSelect(id, checked) {
    if (checked) selectedBatchIds.add(id);
    else selectedBatchIds.delete(id);
    updateBatchBar();
}

function toggleSelectAllPage(checked) {
    var start = (currentDataPage - 1) * ROWS_PER_PAGE;
    var pageData = filteredData.slice(start, start + ROWS_PER_PAGE);
    pageData.forEach(function (item) {
        if (checked) selectedBatchIds.add(item.id);
        else selectedBatchIds.delete(item.id);
    });
    document.querySelectorAll('#dataBody .row-checkbox').forEach(function (cb) {
        cb.checked = checked;
    });
    updateBatchBar();
}

function clearBatchSelection() {
    selectedBatchIds.clear();
    var masterCb = document.getElementById('selectAllPageCb');
    if (masterCb) masterCb.checked = false;
    document.querySelectorAll('#dataBody .row-checkbox').forEach(function (cb) {
        cb.checked = false;
    });
    updateBatchBar();
}

function updateBatchBar() {
    var bar = document.getElementById('batchActionBar');
    var txt = document.getElementById('batchCountText');
    if (!bar || !txt) return;
    var count = selectedBatchIds.size;
    if (count > 0 && canBatchUpdate()) {
        txt.textContent = count + ' berkas dipilih';
        bar.classList.add('show');
    } else {
        bar.classList.remove('show');
    }
}

function toggleRowSelectByIdx(idx, start, checked) {
    var item = filteredData[start + idx];
    if (!item) return;
    toggleRowSelect(item.id, checked);
}

function handleDeleteByIdx(idx, start) {
    var item = filteredData[start + idx];
    if (!item) return;
    handleDelete(item.id);
}

function handleBatchComplete() {
    var ids = Array.from(selectedBatchIds);
    if (ids.length === 0) return;
    openUiDialog({
        tone: 'success',
        icon: 'done_all',
        title: 'Selesaikan Berkas Massal?',
        desc: 'Sebanyak ' + ids.length + ' berkas yang dipilih akan diperbarui statusnya menjadi "Selesai" sekaligus.',
        cancelText: 'Batal',
        confirmText: 'Tandai Selesai (' + ids.length + ')',
        confirmIcon: 'check',
        confirmClass: 'btn-success',
        onConfirm: function () {
            showLoading();
            google.script.run
                .withSuccessHandler(function (r) {
                    hideLoading();
                    if (handleUnauthorized(r)) return;
                    if (r && r.status === 'success') {
                        invalidateClientCache('all');
                        showToast(r.message, 'success', 'Pembaruan Massal Berhasil');
                        clearBatchSelection();
                        loadData(true);
                    } else {
                        showToast((r && r.message) ? r.message : 'Gagal memperbarui massal.', 'error');
                    }
                })
                .withFailureHandler(function (e) {
                    hideLoading();
                    showToast('Gagal memperbarui massal: ' + e.message, 'error');
                })
                .batchUpdateStatus(SESSION.token, ids, 'Selesai');
        }
    });
}

function renderDataTable() {
    var tbody = document.getElementById('dataBody');
    var totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE);
    if (totalPages > 0 && currentDataPage > totalPages) currentDataPage = totalPages;
    if (currentDataPage < 1) currentDataPage = 1;
    var start = (currentDataPage - 1) * ROWS_PER_PAGE;
    var pageData = filteredData.slice(start, start + ROWS_PER_PAGE);
    var role = SESSION.role;
    var showCb = canBatchUpdate();

    var thCb = document.getElementById('thBatchSelect');
    if (thCb) thCb.style.display = showCb ? '' : 'none';
    var masterCb = document.getElementById('selectAllPageCb');
    if (masterCb) {
        masterCb.checked = pageData.length > 0 && pageData.every(function (it) { return selectedBatchIds.has(it.id); });
    }

    if (pageData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="' + (showCb ? 6 : 5) + '"><div class="empty-state"><span class="material-icons-round">inbox</span><h3>Tidak Ada Data</h3><p>Tidak ditemukan data yang sesuai dengan kriteria pencarian.</p></div></td></tr>';
        document.getElementById('dataPagination').innerHTML = '';
        updateBatchBar();
        return;
    }

    tbody.innerHTML = pageData.map(function (item, idx) {
        var rowNum = start + idx + 1;
        var statusCol = getStatusBadge(item.status);

        var actionBtns = '<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;justify-content:flex-end;">';
        actionBtns += '<button class="btn btn-secondary btn-sm" style="font-size:10px;padding:5px 8px;" onclick="showDetail(' + idx + ',' + start + ')" title="Lihat Detail"><span class="material-icons-round" style="font-size:14px;">visibility</span></button>';
        if (role === 'admin' || role === 'staf' || role === 'verifikator') {
            actionBtns += '<button class="btn btn-secondary btn-sm" style="font-size:10px;padding:5px 8px;color:var(--accent-blue);border-color:rgba(26,35,126,0.22);" onclick="openEditDataModal(' + idx + ',' + start + ')" title="Edit Data Berkas"><span class="material-icons-round" style="font-size:14px;">edit_note</span> Edit</button>';
            actionBtns += '<button class="btn btn-primary btn-sm" style="font-size:10px;padding:5px 8px;" onclick="openUpdateStatusModal(' + idx + ',' + start + ')" title="Update Status &amp; SKPP"><span class="material-icons-round" style="font-size:14px;">published_with_changes</span> Status</button>';
        }
        if (role === 'admin') {
            actionBtns += '<button class="btn btn-danger btn-sm" style="font-size:10px;padding:5px 7px;" onclick="handleDeleteByIdx(' + idx + ',' + start + ')" title="Hapus Data"><span class="material-icons-round" style="font-size:14px;">delete</span></button>';
        }
        actionBtns += '</div>';

        var ketInfo = '';
        if ((item.status === 'Ditolak' || item.status === 'Revisi (TMS)') && item.keterangan) {
            ketInfo = '<div class="cell-sub" style="color:#c62828;max-width:200px;" title="' + escapeHtml(item.keterangan) + '">↳ ' + escapeHtml(item.keterangan) + '</div>';
        }
        var skppInfo = item.noSkpp
            ? '<div class="cell-sub" style="color:var(--accent-green);font-weight:600;">SKPP: ' + escapeHtml(item.noSkpp) + '</div>'
            : '';

        var slaBadge = '';
        var rowClass = '';
        if (item.slaLevel === 'kritis') {
            rowClass = 'sla-row-kritis';
            slaBadge = '<div><span class="sla-badge kritis">⚠ ' + item.hariKerja + ' hari kerja</span></div>';
        } else if (item.slaLevel === 'peringatan') {
            rowClass = 'sla-row-peringatan';
            slaBadge = '<div><span class="sla-badge peringatan">⏳ ' + item.hariKerja + ' hari kerja</span></div>';
        }

        var tglSingkat = item.timestamp ? formatDateToId(item.timestamp, false) : '-';

        var cbCell = showCb
            ? '<td style="text-align:center;"><input type="checkbox" class="row-checkbox" ' + (selectedBatchIds.has(item.id) ? 'checked' : '') + ' onchange="toggleRowSelectByIdx(' + idx + ',' + start + ', this.checked)" /></td>'
            : '';

        return '<tr class="' + rowClass + '">' +
            cbCell +
            '<td style="text-align:center;font-weight:600;color:var(--text-muted);">' + rowNum + '</td>' +
            '<td>' +
            '<div class="cell-primary">' + escapeHtml(item.namaPemohon) + getPegawaiBadge(item.statusPegawai) + '</div>' +
            '<div class="cell-mono">' + escapeHtml(item.nip) + '</div>' +
            '<div class="cell-sub">' + escapeHtml(item.unitKerja || '-') + ' · ' + escapeHtml(item.kabKota || '-') + '</div>' +
            '</td>' +
            '<td>' +
            '<div><span class="urusan-badge ' + getUrusanBadgeClass(item.kategoriUtama || item.urusan) + '">' + escapeHtml(item.kategoriUtama || 'Layanan Gaji') + '</span></div>' +
            '<div class="cell-sub" style="color:var(--text-primary);font-weight:500;">' + escapeHtml(item.urusan) + '</div>' +
            '<div class="cell-sub">' + escapeHtml(item.id) + ' · ' + escapeHtml(tglSingkat) + '</div>' +
            '</td>' +
            '<td>' + statusCol + slaBadge + getStsBadge(item) + skppInfo + ketInfo + '</td>' +
            '<td style="text-align:right;">' + actionBtns + '</td>' +
            '</tr>';
    }).join('');

    renderPagination('dataPagination', totalPages, currentDataPage, function (p) { currentDataPage = p; renderDataTable(); });
}

// --- DETAIL MODAL & AUDIT TRAIL ---
var currentDetailItem = null;

function printCurrentDetailReceipt() {
    if (!currentDetailItem) return;
    printDigitalReceipt(currentDetailItem);
}

function loadAuditTrail(dataId) {
    var box = document.getElementById('detailAuditContent');
    var badge = document.getElementById('detailDurationBadge');
    if (badge) badge.style.display = 'none';
    if (box) box.innerHTML = '<div style="padding:8px 0;color:var(--text-muted);font-size:12px;">Memuat riwayat aktivitas...</div>';

    google.script.run
        .withSuccessHandler(function (res) {
            if (handleUnauthorized(res)) return;
            renderAuditTrail(res);
        })
        .withFailureHandler(function (err) {
            if (box) box.innerHTML = '<div style="color:var(--accent-red);font-size:12px;">Gagal memuat riwayat: ' + escapeHtml(err.message) + '</div>';
        })
        .getAuditLogById(SESSION.token, dataId);
}

function renderAuditTrail(res) {
    var box = document.getElementById('detailAuditContent');
    var badge = document.getElementById('detailDurationBadge');
    if (!box) return;
    if (!res || res.status === 'error') {
        box.innerHTML = '<div style="color:var(--text-muted);font-size:12px;">' + escapeHtml((res && res.message) || 'Riwayat tidak tersedia.') + '</div>';
        return;
    }
    if (badge && res.durasiHariKerja !== null && res.durasiHariKerja !== undefined) {
        badge.textContent = (res.isSelesai ? '✓ Selesai dalam ' : '⏳ Berjalan ') + res.durasiHariKerja + ' hari kerja';
        badge.className = 'audit-duration-pill' + (res.isSelesai ? ' done' : '');
        badge.style.display = 'inline-block';
    }
    var logs = Array.isArray(res.logs) ? res.logs : [];
    if (logs.length === 0) {
        box.innerHTML = '<div style="color:var(--text-muted);font-size:12px;font-style:italic;">Belum ada riwayat log tercatat untuk berkas lama ini (log otomatis aktif untuk setiap perubahan baru).</div>';
        return;
    }
    box.innerHTML = '<div class="audit-timeline">' + logs.slice().reverse().map(function (l) {
        var stBaru = String(l.statusBaru || '');
        var cls = (stBaru === 'Selesai' || stBaru === 'Diterima') ? ' done' : ((stBaru === 'Revisi (TMS)' || stBaru === 'Ditolak' || stBaru === 'Dihapus') ? ' revisi' : '');
        var transisi = (l.statusLama && l.statusLama !== '-' && l.statusLama !== l.statusBaru)
            ? (escapeHtml(l.statusLama) + ' &rarr; <strong>' + escapeHtml(l.statusBaru) + '</strong>')
            : ('<strong>' + escapeHtml(l.statusBaru || '-') + '</strong>');
        return '<div class="audit-item' + cls + '">' +
            '<div class="audit-top"><span class="audit-action">' + escapeHtml(l.aksi) + '</span><span class="audit-time">' + escapeHtml(formatDateToId(l.timestamp, true)) + '</span></div>' +
            '<div class="audit-meta">' + transisi + ' · Oleh: <strong>' + escapeHtml(l.petugas || '-') + '</strong></div>' +
            (l.catatan ? '<div class="audit-note">' + escapeHtml(l.catatan) + '</div>' : '') +
            '</div>';
    }).join('') + '</div>';
}

function showDetail(idx, start) {
    var item = filteredData[start + idx];
    if (!item) return;
    currentDetailItem = item;
    var content = document.getElementById('detailModalContent');

    var dokLink = '-';
    if (item.dokumenUrl && /^https?:\/\//i.test(item.dokumenUrl)) {
        dokLink = '<a href="' + escapeHtml(item.dokumenUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent-blue);text-decoration:none;font-weight:500;"><span class="material-icons-round" style="font-size:14px;vertical-align:middle;">description</span> Lihat Dokumen</a>';
    }

    var ketBlock = '';
    if (item.keterangan) {
        ketBlock = '<tr><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);white-space:nowrap;vertical-align:top;">Keterangan</td><td style="padding:10px 12px;color:#c62828;">' + escapeHtml(item.keterangan) + '</td></tr>';
    }

    var stsBlock = '';
    if (item.adaKelebihanBayar === 'Ya') {
        var isLunas = item.statusSetorSts === 'Sudah Setor';
        stsBlock = '<tr style="border-bottom:1px solid var(--border-glass);background:' + (isLunas ? 'rgba(46,125,50,0.06)' : 'rgba(230,81,0,0.07)') + ';">' +
            '<td style="padding:10px 12px;font-weight:600;color:' + (isLunas ? '#2e7d32' : '#c62828') + ';">Kelebihan Bayar (STS)</td>' +
            '<td style="padding:10px 12px;font-weight:600;">' + escapeHtml(item.statusSetorSts || 'Belum Setor') +
            (item.nominalKelebihanBayar ? ' · ' + escapeHtml(formatRupiah(item.nominalKelebihanBayar)) : '') +
            (item.nomorSts ? ' · No. STS: ' + escapeHtml(item.nomorSts) : '') + '</td></tr>';
    }

    var chkBlock = '';
    var syaratList = (window.checklistSyaratMapGlobal && window.checklistSyaratMapGlobal[item.urusan]) ? window.checklistSyaratMapGlobal[item.urusan] : [];
    var checkedArr = Array.isArray(item.checklistDokumen) ? item.checklistDokumen : [];
    if (checkedArr.length > 0 || syaratList.length > 0) {
        chkBlock = '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);vertical-align:top;">Checklist SOP</td>' +
            '<td style="padding:10px 12px;font-size:12px;"><strong>' + checkedArr.length + '/' + (syaratList.length || checkedArr.length) + ' syarat terverifikasi</strong>' +
            (checkedArr.length > 0 ? '<div style="margin-top:4px;color:var(--text-muted);">' + checkedArr.map(function (c) { return '✓ ' + escapeHtml(c); }).join('<br>') + '</div>' : '') +
            '</td></tr>';
    }

    content.innerHTML = '<table style="width:100%;font-size:13px;border-collapse:collapse;">' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);white-space:nowrap;">ID</td><td style="padding:10px 12px;font-family:monospace;">' + escapeHtml(item.id) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Kab/Kota</td><td style="padding:10px 12px;">' + escapeHtml(item.kabKota) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Satuan Kerja</td><td style="padding:10px 12px;">' + escapeHtml(item.satuanKerja) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Nama Pemohon</td><td style="padding:10px 12px;font-weight:600;">' + escapeHtml(item.namaPemohon) + getPegawaiBadge(item.statusPegawai) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">NIP</td><td style="padding:10px 12px;font-family:monospace;">' + escapeHtml(item.nip) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Jabatan</td><td style="padding:10px 12px;">' + escapeHtml(item.jabatan) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Unit Kerja</td><td style="padding:10px 12px;">' + escapeHtml(item.unitKerja) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Kategori Utama</td><td style="padding:10px 12px;"><span class="urusan-badge ' + getUrusanBadgeClass(item.kategoriUtama) + '">' + escapeHtml(item.kategoriUtama || '-') + '</span></td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Jenis Layanan</td><td style="padding:10px 12px;">' + escapeHtml(item.urusan) + '</td></tr>' +
        (item.noSkpp || item.tglSkpp ? '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(46,125,50,0.05);"><td style="padding:10px 12px;font-weight:600;color:var(--accent-green);">Info SKPP</td><td style="padding:10px 12px;font-weight:600;">No: ' + escapeHtml(item.noSkpp || '-') + ' (Tgl: ' + escapeHtml(formatDateToId(item.tglSkpp, false) || '-') + ')</td></tr>' : '') +
        stsBlock +
        chkBlock +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">No HP</td><td style="padding:10px 12px;">' + escapeHtml(item.noHp) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Operator</td><td style="padding:10px 12px;">' + escapeHtml(item.operator) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Timestamp</td><td style="padding:10px 12px;">' + escapeHtml(formatDateToId(item.timestamp, true)) + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);background:rgba(0,0,0,0.02);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Dokumen</td><td style="padding:10px 12px;">' + dokLink + '</td></tr>' +
        '<tr style="border-bottom:1px solid var(--border-glass);"><td style="padding:10px 12px;font-weight:600;color:var(--text-secondary);">Status</td><td style="padding:10px 12px;">' + getStatusBadge(item.status) + '</td></tr>' +
        ketBlock +
        '</table>';
    var waBtn = document.getElementById('detailWaBtn');
    if (waBtn) {
        waBtn.style.display = formatWaPhone(item.noHp) ? '' : 'none';
    }
    document.getElementById('detailModal').classList.add('active');
    loadAuditTrail(item.id);
}
function sendCurrentDetailWa() {
    if (!currentDetailItem) return;
    openWhatsAppNotification(currentDetailItem);
}
function closeDetailModal() {
    currentDetailItem = null;
    document.getElementById('detailModal').classList.remove('active');
}

// --- EDIT DATA LENGKAP MODAL ---
var pendingEditId = null;

function populateEditDropdownOptions() {
    var skSel = document.getElementById('editSatuanKerja');
    if (skSel && skSel.options.length <= 1) {
        Object.keys(satuanKerjaMapGlobal || {}).forEach(function (sk) {
            var opt = document.createElement('option');
            opt.value = sk; opt.textContent = sk;
            skSel.appendChild(opt);
        });
    }
    var katSel = document.getElementById('editKategoriUtama');
    if (katSel && katSel.options.length <= 1) {
        Object.keys(window.kategoriLayananMapGlobal || {}).forEach(function (kat) {
            var opt = document.createElement('option');
            opt.value = kat; opt.textContent = kat;
            katSel.appendChild(opt);
        });
    }
}

function onEditSatuanKerjaChange(preserveKab) {
    var skVal = document.getElementById('editSatuanKerja').value;
    var kkSel = document.getElementById('editKabKota');
    var kkGroup = document.getElementById('editKabKotaGroup');

    if (isDinasOrUptd(skVal)) {
        if (kkGroup) kkGroup.style.display = 'none';
        kkSel.innerHTML = '<option value="">-- Pilih Kab/Kota --</option>';
        kkSel.value = '';
        var editUk = document.getElementById('editUnitKerja');
        if (editUk && (!editUk.value.trim() || editUk.value.trim() === '-')) {
            editUk.value = skVal;
        }
        return;
    }

    if (kkGroup) kkGroup.style.display = '';
    var list = (skVal && satuanKerjaMapGlobal[skVal]) ? satuanKerjaMapGlobal[skVal] : (window.kabKotaListGlobal || []);
    kkSel.innerHTML = '<option value="">-- Pilih Kab/Kota --</option>';
    list.forEach(function (kk) {
        var opt = document.createElement('option');
        opt.value = kk; opt.textContent = kk;
        kkSel.appendChild(opt);
    });
    if (preserveKab) {
        var found = Array.prototype.some.call(kkSel.options, function (o) { return o.value === preserveKab; });
        if (!found) {
            var customOpt = document.createElement('option');
            customOpt.value = preserveKab; customOpt.textContent = preserveKab;
            kkSel.appendChild(customOpt);
        }
        kkSel.value = preserveKab;
    } else if (list.length === 1) {
        kkSel.value = list[0];
    }
    onEditKabKotaChange();
}

function onEditKabKotaChange() {
    var kkVal = document.getElementById('editKabKota').value;
    var dl = document.getElementById('editSekolahDatalist');
    if (!dl) return;
    dl.innerHTML = '';
    if (!kkVal) return;
    var reqId = ++editSekolahReqSeq;
    google.script.run
        .withSuccessHandler(function (sekolahList) {
            if (reqId !== editSekolahReqSeq) return;
            if (!Array.isArray(sekolahList)) return;
            dl.innerHTML = sekolahList.sort().map(function (s) {
                return '<option value="' + escapeHtml(s) + '"></option>';
            }).join('');
        })
        .withFailureHandler(function () {
            // Abaikan error autocomplete sekolah pada edit modal
        })
        .getSekolahByKabKota(SESSION.token, kkVal);
}

function onEditKategoriChange(preserveJenis) {
    var kat = document.getElementById('editKategoriUtama').value;
    var jSel = document.getElementById('editJenisLayanan');
    jSel.innerHTML = '<option value="">-- Pilih Jenis Layanan --</option>';
    var list = (window.kategoriLayananMapGlobal && window.kategoriLayananMapGlobal[kat]) ? window.kategoriLayananMapGlobal[kat] : [];
    list.forEach(function (item) {
        var opt = document.createElement('option');
        opt.value = item.nama; opt.textContent = item.nama;
        jSel.appendChild(opt);
    });
    if (preserveJenis) {
        var exists = Array.prototype.some.call(jSel.options, function (o) { return o.value === preserveJenis; });
        if (!exists) {
            var extra = document.createElement('option');
            extra.value = preserveJenis; extra.textContent = preserveJenis;
            jSel.appendChild(extra);
        }
        jSel.value = preserveJenis;
    }
}

function openEditDataModal(idx, start) {
    var item = filteredData[start + idx];
    if (!item) return;
    populateEditDropdownOptions();
    pendingEditId = item.id;
    document.getElementById('editDataIdLabel').textContent = item.id;
    document.getElementById('editNamaPemohon').value = item.namaPemohon || '';
    document.getElementById('editNip').value = item.nip || '';
    if (document.getElementById('editStatusPegawai')) {
        document.getElementById('editStatusPegawai').value = item.statusPegawai || '';
    }
    document.getElementById('editJabatan').value = item.jabatan || '';
    document.getElementById('editNoHp').value = item.noHp || '';
    document.getElementById('editSatuanKerja').value = item.satuanKerja || '';
    onEditSatuanKerjaChange(item.kabKota || '');
    document.getElementById('editUnitKerja').value = item.unitKerja || '';
    document.getElementById('editKategoriUtama').value = item.kategoriUtama || '';
    onEditKategoriChange(item.urusan || '');
    document.getElementById('editStatus').value = normalizeStatusClient(item.status);
    document.getElementById('editTglSkpp').value = formatDateToId(item.tglSkpp, false);
    document.getElementById('editNoSkpp').value = item.noSkpp || '';
    if (document.getElementById('editAdaKelebihanBayar')) {
        document.getElementById('editAdaKelebihanBayar').value = item.adaKelebihanBayar === 'Ya' ? 'Ya' : 'Tidak';
        toggleStsFields('edit');
        if (item.adaKelebihanBayar === 'Ya') {
            document.getElementById('editNominalKelebihanBayar').value = item.nominalKelebihanBayar || '';
            document.getElementById('editNomorSts').value = item.nomorSts || '';
            document.getElementById('editStatusSetorSts').value = item.statusSetorSts || 'Belum Setor';
        }
    }
    document.getElementById('editKeterangan').value = item.keterangan || '';
    document.getElementById('editDataModal').classList.add('active');
}

function closeEditDataModal() {
    pendingEditId = null;
    document.getElementById('editDataModal').classList.remove('active');
}

function confirmEditData(e) {
    if (e) e.preventDefault();
    if (!pendingEditId) return;
    var editNama = document.getElementById('editNamaPemohon').value.trim();
    if (!editNama) {
        showToast('Nama pemohon wajib diisi.', 'error');
        document.getElementById('editNamaPemohon').focus();
        return;
    }
    var nipDigits = String(document.getElementById('editNip').value || '').replace(/\D/g, '');
    if (nipDigits.length !== 18) {
        showToast('NIP harus terdiri dari tepat 18 digit angka.', 'error');
        document.getElementById('editNip').focus();
        return;
    }
    var editHpRaw = String(document.getElementById('editNoHp').value || '').trim();
    if (editHpRaw && editHpRaw.replace(/\D/g, '').length < 9) {
        showToast('No. HP tidak valid (minimal 9 digit angka, atau kosongkan karena opsional).', 'error');
        document.getElementById('editNoHp').focus();
        return;
    }
    var editTglSkppVal = String(document.getElementById('editTglSkpp').value || '').trim();
    if (editTglSkppVal && !isValidDateId(editTglSkppVal)) {
        showToast('Format Tanggal SKPP harus dd/mm/yyyy yang valid (contoh: 01/12/2026).', 'error');
        document.getElementById('editTglSkpp').focus();
        return;
    }
    var payload = {
        namaPemohon: editNama,
        nip: nipDigits,
        statusPegawai: document.getElementById('editStatusPegawai') ? document.getElementById('editStatusPegawai').value : '',
        jabatan: document.getElementById('editJabatan').value.trim(),
        noHp: document.getElementById('editNoHp').value.trim(),
        satuanKerja: document.getElementById('editSatuanKerja').value,
        kabKota: document.getElementById('editKabKota').value,
        unitKerja: document.getElementById('editUnitKerja').value.trim(),
        kategoriUtama: document.getElementById('editKategoriUtama').value,
        jenisLayanan: document.getElementById('editJenisLayanan').value,
        status: document.getElementById('editStatus').value,
        tglSkpp: editTglSkppVal,
        noSkpp: document.getElementById('editNoSkpp').value.trim(),
        adaKelebihanBayar: document.getElementById('editAdaKelebihanBayar') ? document.getElementById('editAdaKelebihanBayar').value : 'Tidak',
        nominalKelebihanBayar: document.getElementById('editNominalKelebihanBayar') ? document.getElementById('editNominalKelebihanBayar').value.trim() : '',
        nomorSts: document.getElementById('editNomorSts') ? document.getElementById('editNomorSts').value.trim() : '',
        statusSetorSts: document.getElementById('editStatusSetorSts') ? document.getElementById('editStatusSetorSts').value : '',
        keterangan: document.getElementById('editKeterangan').value.trim()
    };
    var targetId = pendingEditId;
    var saveBtn = document.getElementById('btnSaveEditData');
    if (saveBtn) saveBtn.disabled = true;
    showLoading();
    google.script.run
        .withSuccessHandler(function (res) {
            hideLoading();
            if (saveBtn) saveBtn.disabled = false;
            if (handleUnauthorized(res)) return;
            if (res && res.status === 'success') {
                closeEditDataModal();
                invalidateClientCache('all');
                showToast(res.message, 'success');
                loadData(true);
            } else {
                showToast((res && res.message) ? res.message : 'Gagal memperbarui data.', 'error');
            }
        })
        .withFailureHandler(function (err) {
            hideLoading();
            if (saveBtn) saveBtn.disabled = false;
            showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
        })
        .editData(SESSION.token, targetId, payload);
}

var pendingUpdateId = null;
var pendingUpdateItem = null;

function isServiceSkppType(item) {
    if (!item) return false;
    if (item.kategoriUtama === 'Penghentian Gaji & SKPP') return true;
    if (item.noSkpp || item.tglSkpp || item.adaKelebihanBayar === 'Ya') return true;
    var katMap = window.kategoriLayananMapGlobal || {};
    var found = false;
    Object.keys(katMap).forEach(function (k) {
        (katMap[k] || []).forEach(function (svc) {
            if (svc && svc.nama === item.urusan && svc.skpp) found = true;
        });
    });
    return found;
}

function openUpdateStatusModal(idx, start) {
    var item = filteredData[start + idx];
    if (!item) return;
    pendingUpdateId = item.id;
    pendingUpdateItem = item;
    var showSkpp = isServiceSkppType(item);

    document.getElementById('upStatusDataId').textContent = item.id + ' — ' + item.namaPemohon;
    document.getElementById('upStatusSelect').value = normalizeStatusClient(item.status);
    document.getElementById('upTglSkpp').value = formatDateToId(item.tglSkpp, false);
    document.getElementById('upNoSkpp').value = item.noSkpp || '';
    document.getElementById('upKeterangan').value = item.keterangan || '';
    renderSopChecklist('upChecklistList', 'upChecklistGroup', item.urusan || '', item.checklistDokumen || []);

    var skppRow = document.getElementById('upSkppFieldsRow');
    var stsGroup = document.getElementById('upStsGroup');
    if (skppRow) skppRow.style.display = showSkpp ? '' : 'none';
    if (stsGroup) stsGroup.style.display = showSkpp ? '' : 'none';

    if (document.getElementById('upAdaKelebihanBayar')) {
        document.getElementById('upAdaKelebihanBayar').value = (showSkpp && item.adaKelebihanBayar === 'Ya') ? 'Ya' : 'Tidak';
        toggleStsFields('up');
        if (showSkpp && item.adaKelebihanBayar === 'Ya') {
            document.getElementById('upNominalKelebihanBayar').value = item.nominalKelebihanBayar || '';
            document.getElementById('upNomorSts').value = item.nomorSts || '';
            document.getElementById('upStatusSetorSts').value = item.statusSetorSts || 'Belum Setor';
        }
    }
    document.getElementById('updateStatusModal').classList.add('active');
}
function closeUpdateStatusModal() {
    pendingUpdateId = null;
    pendingUpdateItem = null;
    document.getElementById('updateStatusModal').classList.remove('active');
}
function confirmUpdateStatus() {
    if (!pendingUpdateId) return;
    var newStatus = document.getElementById('upStatusSelect').value;
    var skppRow = document.getElementById('upSkppFieldsRow');
    var isSkppVisible = !skppRow || skppRow.style.display !== 'none';
    var tglSkpp = isSkppVisible ? String(document.getElementById('upTglSkpp').value || '').trim() : '';
    if (tglSkpp && !isValidDateId(tglSkpp)) {
        showToast('Format Tanggal SKPP harus dd/mm/yyyy yang valid (contoh: 01/12/2026).', 'error');
        document.getElementById('upTglSkpp').focus();
        return;
    }
    var noSkpp = isSkppVisible ? document.getElementById('upNoSkpp').value.trim() : '';
    var ket = document.getElementById('upKeterangan').value.trim();
    var extraMeta = {
        adaKelebihanBayar: (isSkppVisible && document.getElementById('upAdaKelebihanBayar')) ? document.getElementById('upAdaKelebihanBayar').value : 'Tidak',
        nominalKelebihanBayar: (isSkppVisible && document.getElementById('upNominalKelebihanBayar')) ? document.getElementById('upNominalKelebihanBayar').value.trim() : '',
        nomorSts: (isSkppVisible && document.getElementById('upNomorSts')) ? document.getElementById('upNomorSts').value.trim() : '',
        statusSetorSts: (isSkppVisible && document.getElementById('upStatusSetorSts')) ? document.getElementById('upStatusSetorSts').value : '',
        checklistDokumen: getCheckedSopItems('upChecklistList')
    };
    var dataId = pendingUpdateId;
    var waPreviewItem = pendingUpdateItem ? Object.assign({}, pendingUpdateItem, {
        status: newStatus,
        keterangan: ket,
        tglSkpp: tglSkpp,
        noSkpp: noSkpp
    }) : null;
    handleStatusChange(dataId, newStatus, ket, tglSkpp, noSkpp, extraMeta, waPreviewItem);
}

function handleStatusChange(id, newStatus, keterangan, tglSkpp, noSkpp, extraMeta, waItem) {
    if (!newStatus) return;
    keterangan = keterangan || '';
    var upBtn = document.getElementById('btnSaveUpdateStatus');
    if (upBtn) upBtn.disabled = true;
    showLoading();
    google.script.run
        .withSuccessHandler(function (r) {
            hideLoading();
            if (upBtn) upBtn.disabled = false;
            if (handleUnauthorized(r)) return;
            if (r && r.status === 'success') {
                closeUpdateStatusModal();
                invalidateClientCache('all');
                showToast(r.message, 'success');
                loadData(true);
                if (waItem && formatWaPhone(waItem.noHp) && (newStatus === 'Revisi (TMS)' || newStatus === 'Selesai')) {
                    openUiDialog({
                        tone: newStatus === 'Selesai' ? 'success' : 'warning',
                        icon: 'chat',
                        title: 'Status Diperbarui — Kirim Info ke Pemohon?',
                        desc: 'Berkas ' + waItem.id + ' (' + waItem.namaPemohon + ') telah diubah menjadi "' + newStatus + '". Anda dapat langsung mengirim pemberitahuan resmi via WhatsApp.',
                        cancelText: 'Nanti Saja',
                        confirmText: 'Kirim Info via WhatsApp',
                        confirmIcon: 'chat',
                        confirmClass: 'btn-wa',
                        onConfirm: function () { openWhatsAppNotification(waItem); }
                    });
                }
            }
            else showToast((r && r.message) ? r.message : 'Gagal memperbarui status.', 'error');
        })
        .withFailureHandler(function (e) {
            hideLoading();
            if (upBtn) upBtn.disabled = false;
            showToast('Gagal: ' + e.message, 'error');
        })
        .updateDataStatus(SESSION.token, id, newStatus, keterangan, tglSkpp, noSkpp, extraMeta || null);
}

function handleDelete(id) {
    if (SESSION.role !== 'admin') { showToast('Hanya admin yang dapat menghapus.', 'error'); return; }
    openUiDialog({
        tone: 'danger',
        icon: 'delete_outline',
        title: 'Hapus Data Berkas?',
        desc: 'Berkas dengan ID "' + id + '" akan dihapus permanen dari sistem dan tidak dapat dikembalikan.',
        cancelText: 'Batal',
        confirmText: 'Ya, Hapus',
        confirmIcon: 'delete',
        confirmClass: 'btn-danger',
        onConfirm: function () {
            showLoading();
            google.script.run
                .withSuccessHandler(function (r) {
                    hideLoading();
                    if (handleUnauthorized(r)) return;
                    if (r && r.status === 'success') {
                        invalidateClientCache('all');
                        selectedBatchIds.delete(id);
                        updateBatchBar();
                        showToast(r.message, 'success', 'Data Dihapus');
                        loadData(true);
                    } else {
                        showToast((r && r.message) ? r.message : 'Gagal menghapus data.', 'error');
                    }
                })
                .withFailureHandler(function (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); })
                .deleteData(SESSION.token, id);
        }
    });
}

