// ============================================================
// KONFIGURASI API BACKEND (GOOGLE APPS SCRIPT — DUAL MODE)
// Ganti URL di bawah dengan URL Web App Google Apps Script Anda (/exec)
// ============================================================
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbzF5jfm-Xy6f2sOTqEyZ4t5-LdQ5wbI-tgC1htKsk9LyboxYyMT95hWpJTsnwlpuewpGg/exec';

const IS_GAS_NATIVE = (typeof google !== 'undefined' && google.script && google.script.run);

(function initGasFetchAdapter() {
    if (IS_GAS_NATIVE) return; // Berjalan langsung di Google Apps Script

    function createRunner(successHandler, failureHandler) {
        return new Proxy({}, {
            get: function (_target, prop) {
                if (prop === 'withSuccessHandler') {
                    return function (fn) { return createRunner(fn, failureHandler); };
                }
                if (prop === 'withFailureHandler') {
                    return function (fn) { return createRunner(successHandler, fn); };
                }
                if (prop === 'withUserObject') {
                    return function () { return createRunner(successHandler, failureHandler); };
                }
                if (typeof prop === 'symbol' || prop === 'then') return undefined;

                return function () {
                    var args = Array.prototype.slice.call(arguments);
                    var callError = function (msg) {
                        var err = new Error(msg);
                        if (typeof failureHandler === 'function') {
                            failureHandler(err);
                        } else {
                            console.error('GAS API Error [' + String(prop) + ']:', err);
                        }
                    };

                    if (!GAS_API_URL || GAS_API_URL.indexOf('GANTI_DENGAN_DEPLOYMENT_ID_ANDA') !== -1) {
                        callError('GAS_API_URL di index.html belum diisi dengan URL Web App Google Apps Script (/exec).');
                        return;
                    }

                    var actionName = String(prop);
                    var timeoutMs = (actionName === 'submitData' || actionName === 'importSkppBatch' || actionName === 'repairExistingData') ? 65000 : 35000;
                    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
                    var timeoutId = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

                    var fetchOpts = {
                        method: 'POST',
                        redirect: 'follow',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({ action: actionName, args: args })
                    };
                    if (controller) fetchOpts.signal = controller.signal;

                    fetch(GAS_API_URL, fetchOpts)
                        .then(function (resp) {
                            return resp.text().then(function (text) {
                                if (timeoutId) clearTimeout(timeoutId);
                                if (!resp.ok) {
                                    throw new Error('HTTP ' + resp.status + ' dari server GAS.');
                                }
                                var data;
                                try {
                                    data = JSON.parse(text);
                                } catch (parseErr) {
                                    throw new Error('Respons server GAS bukan JSON. Pastikan deployment Web App diset "Execute as: Me" dan "Who has access: Anyone".');
                                }
                                if (!data || data.ok === false) {
                                    throw new Error((data && data.error) ? data.error : 'Gagal memproses permintaan di server.');
                                }
                                if (typeof successHandler === 'function') {
                                    successHandler(data.result);
                                }
                            });
                        })
                        .catch(function (err) {
                            if (timeoutId) clearTimeout(timeoutId);
                            if (err && err.name === 'AbortError') {
                                callError('Koneksi ke server melebihi batas waktu (' + Math.round(timeoutMs / 1000) + ' detik). Periksa jaringan lalu coba lagi.');
                                return;
                            }
                            callError(err && err.message ? err.message : String(err));
                        });
                };
            }
        });
    }

    window.google = window.google || {};
    window.google.script = window.google.script || {};
    Object.defineProperty(window.google.script, 'run', {
        get: function () { return createRunner(null, null); },
        configurable: true
    });
})();

// ============================================================
// GLOBAL ERROR HANDLER & KEYBOARD SHORTCUTS
// ============================================================
var _lastGlobalErrorToastAt = 0;
window.onerror = function (msg, url, line, col, error) {
    console.error('SIDILAGA Runtime Error:', msg, 'at line', line, error);
    try {
        var now = Date.now();
        if (now - _lastGlobalErrorToastAt > 5000) {
            _lastGlobalErrorToastAt = now;
            showToast('Terjadi kendala tak terduga pada halaman. Silakan muat ulang (Ctrl+F5) jika diperlukan.', 'error');
        }
    } catch (e) { /* abaikan jika DOM belum siap */ }
    return false;
};

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (typeof closeAllActionDropdowns === 'function') closeAllActionDropdowns();
    var dialog = document.getElementById('sidilagaDialogModal');
    if (dialog && dialog.classList.contains('active')) { closeUiDialog(); return; }
    ['addUserModal', 'resetPwModal', 'changeOwnPwModal', 'detailModal', 'editDataModal', 'updateStatusModal'].forEach(function (id) {
        var m = document.getElementById(id);
        if (m && m.classList.contains('active')) {
            if (id === 'addUserModal') closeAddUserModal();
            else if (id === 'resetPwModal') closeResetPwModal();
            else if (id === 'changeOwnPwModal') closeChangeOwnPwModal();
            else if (id === 'detailModal') closeDetailModal();
            else if (id === 'editDataModal') closeEditDataModal();
            else if (id === 'updateStatusModal') closeUpdateStatusModal();
        }
    });
});

function togglePasswordVisibility(inputId, btn) {
    var input = document.getElementById(inputId);
    if (!input) return;
    var isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    if (btn) {
        var icon = btn.querySelector('.material-icons-round');
        if (icon) icon.textContent = isHidden ? 'visibility_off' : 'visibility';
    }
}

// ============================================================
// STATE
// ============================================================
var SESSION = { token: null, username: null, role: null, nama: null };
var allData = [];
var filteredData = [];
var allUsers = [];
var lastDashboardStats = null;
var currentDataPage = 1;
var ROWS_PER_PAGE = 15;
var sekolahReqSeq = 0;
var editSekolahReqSeq = 0;

// ============================================================
// SMART CLIENT CACHE (TTL 2 MENIT — OTOMATIS INVALIDATE SAAT WRITE)
// ============================================================
var CLIENT_CACHE_TTL = 120000;
var CLIENT_CACHE = {
    data: null,
    dataAt: 0,
    recap: null,
    recapAt: 0,
    dashboard: {}
};

function isCacheFresh(ts) {
    return Boolean(ts && (Date.now() - ts) < CLIENT_CACHE_TTL);
}

function invalidateClientCache(scope) {
    var s = scope || 'all';
    if (s === 'all' || s === 'data') {
        CLIENT_CACHE.data = null;
        CLIENT_CACHE.dataAt = 0;
        if (typeof nipLookupCache !== 'undefined') nipLookupCache = {};
    }
    if (s === 'all' || s === 'recap') { CLIENT_CACHE.recap = null; CLIENT_CACHE.recapAt = 0; }
    if (s === 'all' || s === 'dashboard') { CLIENT_CACHE.dashboard = {}; }
}

function clearAppState() {
    invalidateClientCache('all');
    allData = [];
    filteredData = [];
    monthlyRecapData = [];
    rawRecapEntries = [];
    if (typeof rekapFilterInitialized !== 'undefined') rekapFilterInitialized = false;
    allUsers = [];
    lastDashboardStats = null;
    parsedImportRows = [];
    nipLookupCache = {};
    if (typeof clearNipHelpers === 'function') clearNipHelpers();
    activeQuickStatus = '';
    currentDataPage = 1;
    if (typeof selectedBatchIds !== 'undefined' && selectedBatchIds) selectedBatchIds.clear();
    var idsToClear = ['filterKeyword', 'filterSatuanKerja', 'filterKabKota', 'filterUrusan', 'filterSla', 'filterDateFrom', 'filterDateTo'];
    idsToClear.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = '';
    });
    var dataBody = document.getElementById('dataBody');
    if (dataBody) dataBody.innerHTML = '';
    var usersBody = document.getElementById('usersBody');
    if (usersBody) usersBody.innerHTML = '';
    if (typeof resetImportPreview === 'function') resetImportPreview();
    if (typeof updateBatchBar === 'function') updateBatchBar();
    if (typeof applyOfficialSignatories === 'function' && typeof DEFAULT_OFFICIAL_SIGNATORIES !== 'undefined') {
        applyOfficialSignatories(DEFAULT_OFFICIAL_SIGNATORIES, 'Default Sistem');
    }
}

function safeSessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
}
function safeSessionSet(key, val) {
    try { sessionStorage.setItem(key, val); } catch (e) { /* mode privat / storage diblokir */ }
}
function safeSessionRemove(key) {
    try { sessionStorage.removeItem(key); } catch (e) { /* mode privat / storage diblokir */ }
}

function handleUnauthorized(res) {
    if (res && res.code === 'UNAUTHORIZED') {
        SESSION = { token: null, username: null, role: null, nama: null };
        safeSessionRemove('session');
        clearAppState();
        showLogin();
        showToast(res.message || 'Sesi Anda telah berakhir. Silakan login kembali.', 'warning', 'Sesi Berakhir');
        return true;
    }
    return false;
}

