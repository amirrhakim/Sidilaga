// ============================================================
// LOGIN / LOGOUT / SESSION
// ============================================================
function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const btn = document.getElementById('loginBtn');
    const errDiv = document.getElementById('loginError');
    const errMsg = document.getElementById('loginErrorMsg');

    errDiv.classList.remove('show');
    btn.disabled = true;

    google.script.run
        .withSuccessHandler(function (result) {
            btn.disabled = false;
            if (result && result.status === 'success') {
                SESSION = { token: result.token, username: result.username, role: result.role, nama: result.nama };
                safeSessionSet('session', JSON.stringify(SESSION));
                showApp();
                showToast('Selamat datang, ' + result.nama + '!', 'success');
            } else {
                errMsg.textContent = (result && result.message) ? result.message : 'Gagal login.';
                errDiv.classList.add('show');
            }
        })
        .withFailureHandler(function (err) {
            btn.disabled = false;
            errMsg.textContent = 'Koneksi gagal: ' + err.message;
            errDiv.classList.add('show');
        })
        .login(username, password);
}

function handleLogout() {
    var userLabel = (SESSION && SESSION.nama) ? SESSION.nama : (SESSION.username || 'Pengguna');
    var roleLabel = (SESSION && SESSION.role) ? (SESSION.role.charAt(0).toUpperCase() + SESSION.role.slice(1)) : '';
    openUiDialog({
        tone: 'danger',
        icon: 'logout',
        title: 'Keluar dari SIDILAGA?',
        desc: 'Sesi Anda akan diakhiri dengan aman. Anda dapat masuk kembali kapan saja.',
        extraHtml: '<div class="ui-dialog-user-chip"><span class="material-icons-round" style="font-size:16px;color:var(--accent-blue);">account_circle</span><strong>' + escapeHtml(userLabel) + '</strong>' + (roleLabel ? '<span>· ' + escapeHtml(roleLabel) + '</span>' : '') + '</div>',
        cancelText: 'Tetap Masuk',
        confirmText: 'Ya, Keluar',
        confirmIcon: 'logout',
        confirmClass: 'btn-danger',
        onConfirm: function () {
            if (SESSION.token) {
                google.script.run.logout(SESSION.token);
            }
            SESSION = { token: null, username: null, role: null, nama: null };
            safeSessionRemove('session');
            clearAppState();
            showLogin();
            showToast('Anda telah keluar dari sistem dengan aman.', 'info', 'Sampai Jumpa');
        }
    });
}

function openChangeOwnPwModal() {
    document.getElementById('changeOwnPwForm').reset();
    document.getElementById('changeOwnPwModal').classList.add('active');
}
function closeChangeOwnPwModal() {
    document.getElementById('changeOwnPwModal').classList.remove('active');
}
function handleChangeOwnPassword(e) {
    e.preventDefault();
    var curPw = document.getElementById('curOwnPwInput').value;
    var newPw = document.getElementById('newOwnPwInput').value;
    var confPw = document.getElementById('confirmOwnPwInput').value;
    if (newPw.trim().length < 5) {
        showToast('Password baru minimal 5 karakter.', 'error');
        return;
    }
    if (newPw !== confPw) {
        showToast('Konfirmasi password baru tidak cocok.', 'error');
        return;
    }
    showLoading();
    google.script.run
        .withSuccessHandler(function (r) {
            hideLoading();
            if (handleUnauthorized(r)) return;
            if (r && r.status === 'success') {
                if (r.newToken) {
                    SESSION.token = r.newToken;
                    safeSessionSet('session', JSON.stringify(SESSION));
                }
                showToast(r.message, 'success');
                closeChangeOwnPwModal();
            } else {
                showToast((r && r.message) ? r.message : 'Gagal mengubah password.', 'error');
            }
        })
        .withFailureHandler(function (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
        })
        .changeOwnPassword(SESSION.token, curPw, newPw);
}

function tryResumeSession() {
    const saved = safeSessionGet('session');
    if (!saved) { showLogin(); return; }

    try {
        const parsed = JSON.parse(saved);
        if (!parsed.token) { showLogin(); return; }

        showLoading();
        google.script.run
            .withSuccessHandler(function (result) {
                hideLoading();
                if (result.status === 'valid') {
                    SESSION = { token: parsed.token, username: result.username, role: result.role, nama: result.nama };
                    showApp();
                } else {
                    safeSessionRemove('session');
                    showLogin();
                }
            })
            .withFailureHandler(function () {
                hideLoading();
                safeSessionRemove('session');
                showLogin();
            })
            .checkSession(parsed.token);
    } catch (e) {
        safeSessionRemove('session');
        showLogin();
    }
}

function showLogin() {
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('appContainer').classList.add('hidden');
    document.getElementById('publicSearchScreen').classList.add('hidden');
    document.getElementById('loginForm').reset();
    document.getElementById('loginError').classList.remove('show');
}

function showApp() {
    try {
        document.getElementById('loginScreen').classList.add('hidden');
        document.getElementById('publicSearchScreen').classList.add('hidden');
        document.getElementById('appContainer').classList.remove('hidden');
        applyRoleUI();
        populateDropdowns();
        var defaultPage = (SESSION.role === 'admin' || SESSION.role === 'pimpinan') ? 'dashboard' : 'data';
        navigateTo(defaultPage);
    } catch (e) {
        console.error('showApp error:', e);
        document.getElementById('appContainer').classList.remove('hidden');
        document.getElementById('loginScreen').classList.add('hidden');
        showToast('Terjadi kesalahan saat memuat aplikasi: ' + e.message, 'error');
    }
}

function showPublicSearch() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('appContainer').classList.add('hidden');
    document.getElementById('publicSearchScreen').classList.remove('hidden');
    document.getElementById('publicSearchInput').value = '';
    document.getElementById('publicSearchResults').innerHTML = '';
}

function hidePublicSearch() {
    document.getElementById('publicSearchScreen').classList.add('hidden');
    showLogin();
}

function buildTrackingCardHtml(item) {
    var st = String(item.status || 'Menunggu Verifikasi').trim();
    var isDone = (st === 'Selesai' || st === 'Diterima');
    var isRevisi = (st === 'Revisi (TMS)' || st === 'Ditolak');
    var isProses = (st === 'Diproses SIMGAJI');

    // Step 1: Berkas Diterima (always done)
    var s1Cls = 'done';
    var s1Icon = 'check';
    var s1Sub = item.timestamp ? escapeHtml(formatDateToId(item.timestamp, false)) : 'Tercatat';

    // Step 2: Verifikasi & Proses SIMGAJI
    var s2Cls = isDone ? 'done' : (isRevisi ? 'error' : (isProses ? 'active' : 'active'));
    var s2Icon = isDone ? 'check' : (isRevisi ? 'priority_high' : 'sync');
    var s2Title = isRevisi ? 'Perlu Revisi (TMS)' : (isProses ? 'Diproses SIMGAJI' : 'Verifikasi Berkas');
    var s2Sub = isDone ? 'Terverifikasi' : (isRevisi ? 'Lengkapi dokumen' : (isProses ? 'Input SIMGAJI Taspen' : 'Antrean verifikasi'));

    // Step 3: Selesai / Terbit
    var s3Cls = isDone ? 'done' : '';
    var s3Icon = isDone ? 'verified' : 'hourglass_empty';
    var s3Title = (item.noSkpp || item.kategoriUtama === 'Penghentian Gaji & SKPP') ? 'SKPP / Selesai' : 'Selesai (SIMGAJI)';
    var s3Sub = isDone ? 'Layanan tuntas' : 'Menunggu penyelesaian';

    var unitLine = [item.jabatan, item.asalSekolah, item.kabKota].filter(Boolean).join(' · ');

    var extraBox = '';
    if (isRevisi) {
        extraBox += '<div class="track-info-box error"><span class="material-icons-round" style="font-size:18px;">error_outline</span><div><strong>Catatan Revisi / TMS:</strong> ' + escapeHtml(item.keterangan || 'Mohon hubungi Subbagian Keuangan untuk kelengkapan berkas.') + '</div></div>';
    } else if (isDone) {
        if (item.noSkpp || item.tglSkpp) {
            extraBox += '<div class="track-info-box success"><span class="material-icons-round" style="font-size:18px;">assignment_turned_in</span><div><strong>SKPP Terbit:</strong> Nomor <strong>' + escapeHtml(item.noSkpp || '-') + '</strong>' + (item.tglSkpp ? ' (Tanggal: ' + escapeHtml(formatDateToId(item.tglSkpp, false)) + ')' : '') + '</div></div>';
        } else {
            extraBox += '<div class="track-info-box success"><span class="material-icons-round" style="font-size:18px;">check_circle</span><div>Data telah disesuaikan di <strong>SIMGAJI Taspen</strong>. Perubahan nominal gaji/tunjangan akan berlaku pada daftar gaji periode bulan berikutnya.</div></div>';
        }
    } else if (item.keterangan) {
        extraBox += '<div class="track-info-box neutral"><span class="material-icons-round" style="font-size:18px;">info</span><div><strong>Catatan:</strong> ' + escapeHtml(item.keterangan) + '</div></div>';
    }

    if (item.adaKelebihanBayar === 'Ya') {
        var isLunasSts = item.statusSetorSts === 'Sudah Setor';
        extraBox += '<div class="track-info-box ' + (isLunasSts ? 'success' : 'error') + '"><span class="material-icons-round" style="font-size:18px;">account_balance_wallet</span><div><strong>Status Kelebihan Bayar (STS):</strong> ' +
            (isLunasSts
                ? 'Pengembalian kelebihan bayar telah disetor ke Kas Daerah (Lunas STS).'
                : 'Terdapat catatan kelebihan bayar gaji yang masih menunggu penyetoran STS ke Kas Daerah. Mohon berkoordinasi dengan Subbagian Keuangan.') +
            '</div></div>';
    }

    return '<div class="track-card">' +
        '<div class="track-card-header">' +
        '<div>' +
        '<div class="track-id">' + escapeHtml(item.id) + '</div>' +
        '<div class="track-name">' + escapeHtml(item.namaPemohon) + getPegawaiBadge(item.statusPegawai) + '</div>' +
        '<div class="track-meta">NIP: ' + escapeHtml(item.nip) + (unitLine ? ' &nbsp;|&nbsp; ' + escapeHtml(unitLine) : '') + '</div>' +
        '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
        '<span class="urusan-badge ' + getUrusanBadgeClass(item.kategoriUtama || item.urusan) + '">' + escapeHtml(item.kategoriUtama || 'Layanan Gaji') + '</span>' +
        '<span style="font-size:12px;color:var(--text-secondary);font-weight:500;">' + escapeHtml(item.urusan) + '</span>' +
        '</div>' +
        '</div>' +
        '<div style="text-align:right;">' +
        getStatusBadge(st) +
        (item.updateTerakhir ? '<div style="font-size:10px;color:var(--text-muted);margin-top:6px;">Update: ' + escapeHtml(item.updateTerakhir) + '</div>' : '') +
        '</div>' +
        '</div>' +
        '<div class="track-stepper">' +
        '<div class="track-step ' + s1Cls + '">' +
        '<div class="track-dot"><span class="material-icons-round" style="font-size:16px;">' + s1Icon + '</span></div>' +
        '<div class="track-step-title">Berkas Diterima</div>' +
        '<div class="track-step-sub">' + s1Sub + '</div>' +
        '</div>' +
        '<div class="track-step ' + s2Cls + '">' +
        '<div class="track-dot"><span class="material-icons-round" style="font-size:16px;">' + s2Icon + '</span></div>' +
        '<div class="track-step-title">' + s2Title + '</div>' +
        '<div class="track-step-sub">' + s2Sub + '</div>' +
        '</div>' +
        '<div class="track-step ' + s3Cls + '">' +
        '<div class="track-dot"><span class="material-icons-round" style="font-size:16px;">' + s3Icon + '</span></div>' +
        '<div class="track-step-title">' + s3Title + '</div>' +
        '<div class="track-step-sub">' + s3Sub + '</div>' +
        '</div>' +
        '</div>' +
        extraBox +
        '</div>';
}

var publicSearchSeq = 0;

function handlePublicSearch() {
    var keyword = document.getElementById('publicSearchInput').value.trim();
    var resultsDiv = document.getElementById('publicSearchResults');
    var keyDigits = keyword.replace(/\D/g, '');
    var isIdQuery = /^asn-\d{8}-\d+/i.test(keyword);
    var isNipQuery = keyDigits.length >= 8 && /^[0-9\s-]+$/.test(keyword);
    if (!isIdQuery && !isNipQuery && keyword.length < 4) {
        resultsDiv.innerHTML = '<p style="text-align:center;color:var(--text-muted);font-size:13px;padding:16px;">Masukkan ID Registrasi lengkap (ASN-...), minimal 8 digit NIP, atau minimal 4 huruf Nama.</p>';
        return;
    }
    var reqId = ++publicSearchSeq;
    resultsDiv.innerHTML = '<p style="text-align:center;color:var(--text-muted);font-size:13px;padding:16px;">Melacak progres berkas Anda...</p>';
    google.script.run
        .withSuccessHandler(function (result) {
            if (reqId !== publicSearchSeq) return;
            if (!result || result.status === 'error') {
                resultsDiv.innerHTML = '<p style="text-align:center;color:var(--accent-red);font-size:13px;padding:16px;">' + escapeHtml((result && result.message) || 'Terjadi kesalahan saat melacak.') + '</p>';
                return;
            }
            if (!result.data || result.data.length === 0) {
                resultsDiv.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:13px;"><span class="material-icons-round" style="font-size:36px;opacity:0.35;display:block;margin-bottom:6px;">search_off</span>Berkas tidak ditemukan. Pastikan ID Registrasi, NIP (min. 8 digit), atau Nama sudah benar.</div>';
                return;
            }
            var notice = result.truncated
                ? '<div style="font-size:12px;color:var(--accent-blue);background:rgba(26,35,126,0.06);padding:8px 12px;border-radius:8px;margin-bottom:12px;text-align:center;">Menampilkan 10 berkas terbaru yang cocok. Ketik ID Registrasi atau NIP lengkap untuk hasil lebih spesifik.</div>'
                : '';
            resultsDiv.innerHTML = notice + result.data.map(buildTrackingCardHtml).join('');
        })
        .withFailureHandler(function (err) {
            if (reqId !== publicSearchSeq) return;
            resultsDiv.innerHTML = '<p style="text-align:center;color:var(--accent-red);font-size:13px;padding:16px;">Gagal melacak: ' + escapeHtml(err.message) + '</p>';
        })
        .searchPublicData(keyword);
}

function getStatusBadge(status) {
    var colors = {
        'Menunggu Verifikasi': '#f57c00',
        'Diproses SIMGAJI': '#0277bd',
        'Revisi (TMS)': '#c62828',
        'Selesai': '#2e7d32',
        'Pending': '#f57c00',
        'Diterima': '#2e7d32',
        'Ditolak': '#c62828'
    };
    var bgColors = {
        'Menunggu Verifikasi': 'rgba(245,124,0,0.1)',
        'Diproses SIMGAJI': 'rgba(2,119,189,0.1)',
        'Revisi (TMS)': 'rgba(198,40,40,0.1)',
        'Selesai': 'rgba(46,125,50,0.1)',
        'Pending': 'rgba(245,124,0,0.1)',
        'Diterima': 'rgba(46,125,50,0.1)',
        'Ditolak': 'rgba(198,40,40,0.1)'
    };
    var color = colors[status] || '#666';
    var bg = bgColors[status] || 'rgba(0,0,0,0.05)';
    return '<span style="padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;color:' + color + ';background:' + bg + ';">' + escapeHtml(status || 'Menunggu Verifikasi') + '</span>';
}

// ============================================================
// ROLE-BASED UI
// ============================================================
function applyRoleUI() {
    var role = SESSION.role;
    var isAdmin = role === 'admin';
    var isPimpinan = role === 'pimpinan';
    var isStaf = role === 'staf';
    var isVerifikator = role === 'verifikator';
    var isOperator = role === 'operator';
    var canInput = isAdmin || isStaf || isOperator || isVerifikator;

    // User info bar
    var avatar = document.getElementById('userAvatar');
    avatar.textContent = SESSION.nama ? SESSION.nama.charAt(0).toUpperCase() : '?';
    var avatarClasses = { admin: 'admin-avatar', pimpinan: 'pimpinan-avatar', verifikator: 'verifikator-avatar', staf: 'staf-avatar', operator: 'operator-avatar' };
    avatar.className = 'user-avatar ' + (avatarClasses[role] || 'operator-avatar');

    document.getElementById('userDisplayName').textContent = SESSION.nama || SESSION.username;
    var roleEl = document.getElementById('userDisplayRole');
    roleEl.textContent = role ? (role.charAt(0).toUpperCase() + role.slice(1)) : '-';
    var roleClasses = { admin: 'role-admin', pimpinan: 'role-pimpinan', verifikator: 'role-verifikator', staf: 'role-staf', operator: 'role-operator' };
    roleEl.className = 'user-role ' + (roleClasses[role] || 'role-operator');

    // Show/hide admin-only elements
    document.querySelectorAll('.admin-only').forEach(function (el) {
        el.style.display = isAdmin ? '' : 'none';
    });

    // Dashboard: visible for admin & pimpinan only
    var canDashboard = isAdmin || isPimpinan;
    document.querySelectorAll('.dashboard-allowed').forEach(function (el) {
        el.style.display = canDashboard ? '' : 'none';
    });

    // Input Data: visible for admin, staf, operator, verifikator
    document.querySelectorAll('.input-allowed').forEach(function (el) {
        el.style.display = canInput ? '' : 'none';
    });

    syncOperatorField();
}

function syncOperatorField() {
    var opSel = document.getElementById('operator');
    var note = document.getElementById('operatorLockNote');
    if (!opSel || !SESSION || !SESSION.nama) return;

    var exists = false;
    for (var i = 0; i < opSel.options.length; i++) {
        if (opSel.options[i].value === SESSION.nama) {
            exists = true;
            break;
        }
    }
    if (!exists) {
        var opt = document.createElement('option');
        opt.value = SESSION.nama;
        opt.textContent = SESSION.nama;
        opSel.appendChild(opt);
    }
    opSel.value = SESSION.nama;

    var isAdmin = SESSION.role === 'admin';
    opSel.disabled = !isAdmin;
    if (note) note.style.display = isAdmin ? 'none' : 'block';
}

// ============================================================
// NAVIGATION
// ============================================================
function navigateTo(page) {
    var role = SESSION.role;
    if ((page === 'users' || page === 'import' || page === 'settings') && role !== 'admin') {
        showToast('Akses ditolak. Hanya admin.', 'error');
        return;
    }
    if (page === 'dashboard' && role !== 'admin' && role !== 'pimpinan') {
        page = 'data';
    }
    if (page === 'input' && role === 'pimpinan') {
        showToast('Pimpinan tidak memiliki akses Input Data.', 'error');
        return;
    }

    document.querySelectorAll('.page-section').forEach(function (s) { s.classList.remove('active'); });
    var target = document.getElementById('page-' + page);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-item').forEach(function (n) { n.classList.remove('active'); });
    var navItem = document.querySelector('.nav-item[data-page="' + page + '"]');
    if (navItem) navItem.classList.add('active');

    switch (page) {
        case 'dashboard': refreshDashboard(); break;
        case 'data': loadData(); break;
        case 'rekap': loadMonthlyRecap(); break;
        case 'users': loadUsers(); break;
        case 'settings': loadSignatoriesPage(); break;
    }

    if (window.innerWidth <= 768) toggleSidebar(false);
}

function toggleSidebar(forceState) {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('mobileOverlay');
    const isOpen = forceState !== undefined ? !forceState : sidebar.classList.contains('open');
    if (isOpen) { sidebar.classList.remove('open'); overlay.classList.remove('open'); }
    else { sidebar.classList.add('open'); overlay.classList.add('open'); }
}

// ============================================================
// LOADING / TOAST
// ============================================================
function showLoading() { document.getElementById('spinnerOverlay').classList.add('active'); }
function hideLoading() { document.getElementById('spinnerOverlay').classList.remove('active'); }

function showToast(message, type, title) {
    type = type || 'info';
    var icons = { success: 'check_circle', error: 'error_outline', info: 'info', warning: 'warning_amber' };
    var titles = { success: 'Berhasil', error: 'Terjadi Kendala', info: 'Informasi', warning: 'Perhatian' };
    var container = document.getElementById('toastContainer');
    var toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML =
        '<div class="toast-icon-badge"><span class="material-icons-round toast-icon">' + (icons[type] || 'info') + '</span></div>' +
        '<div class="toast-body">' +
        '<div class="toast-title">' + escapeHtml(title || titles[type] || 'Notifikasi') + '</div>' +
        '<div class="toast-msg">' + escapeHtml(message) + '</div>' +
        '</div>' +
        '<button type="button" class="toast-close" aria-label="Tutup" onclick="dismissToast(this.parentElement)"><span class="material-icons-round" style="font-size:16px;">close</span></button>' +
        '<div class="toast-progress"></div>';
    container.appendChild(toast);
    setTimeout(function () { dismissToast(toast); }, 4200);
}

function dismissToast(el) {
    if (!el || !el.parentNode || el.classList.contains('leaving')) return;
    el.classList.add('leaving');
    setTimeout(function () { if (el.parentNode) el.remove(); }, 280);
}

var uiDialogConfirmCallback = null;

function openUiDialog(opts) {
    opts = opts || {};
    var modal = document.getElementById('sidilagaDialogModal');
    var iconWrap = document.getElementById('uiDialogIconWrap');
    var iconEl = document.getElementById('uiDialogIcon');
    var titleEl = document.getElementById('uiDialogTitle');
    var descEl = document.getElementById('uiDialogDesc');
    var extraEl = document.getElementById('uiDialogExtra');
    var actionsEl = document.getElementById('uiDialogActions');

    iconWrap.className = 'ui-dialog-icon tone-' + (opts.tone || 'primary');
    iconEl.textContent = opts.icon || 'info';
    titleEl.textContent = opts.title || 'Konfirmasi';
    descEl.innerHTML = opts.descHtml || escapeHtml(opts.desc || '');
    extraEl.innerHTML = opts.extraHtml || '';

    uiDialogConfirmCallback = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;

    var btnsHtml = '';
    if (opts.cancelText !== false) {
        btnsHtml += '<button type="button" class="btn btn-secondary" onclick="closeUiDialog()">' + escapeHtml(opts.cancelText || 'Batal') + '</button>';
    }
    if (opts.confirmText) {
        var btnCls = opts.confirmClass || (opts.tone === 'danger' ? 'btn-danger' : (opts.tone === 'success' ? 'btn-success' : 'btn-primary'));
        btnsHtml += '<button type="button" class="btn ' + btnCls + '" onclick="runUiDialogConfirm()">' +
            (opts.confirmIcon ? '<span class="material-icons-round" style="font-size:17px;">' + opts.confirmIcon + '</span> ' : '') +
            escapeHtml(opts.confirmText) + '</button>';
    }
    actionsEl.innerHTML = btnsHtml;
    modal.classList.add('active');
}

function closeUiDialog() {
    uiDialogConfirmCallback = null;
    var modal = document.getElementById('sidilagaDialogModal');
    if (modal) modal.classList.remove('active');
}

function runUiDialogConfirm() {
    var cb = uiDialogConfirmCallback;
    closeUiDialog();
    if (cb) cb();
}

