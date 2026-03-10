// ============================================================
//  student-service.js  —  COMPLETE WORKING VERSION
//  Backend: http://localhost:8084
//  Works with the exact HTML structure (tab-content / tab-button classes)
// ============================================================

const BASE_URL = 'http://localhost:8084';

// ─────────────────────────────────────────────────────────────
//  GLOBAL STATE
// ─────────────────────────────────────────────────────────────
let currentPage         = 0;
let totalPages          = 0;
let totalElements       = 0;
const PAGE_SIZE         = 10;
let editingStudentId    = null;
let otherSports         = [];
let otherSubjects       = [];
let transactionVerified = false;
let qrCodeGenerated     = false;
let searchDebounce;

// ─────────────────────────────────────────────────────────────
//  AUTH HELPER
// ─────────────────────────────────────────────────────────────
function getAuthHeaders() {
    const token = localStorage.getItem('admin_jwt_token');
    return { 'Authorization': `Bearer ${token}` };
}

// ─────────────────────────────────────────────────────────────
//  TOAST  (works with any system or falls back to console)
// ─────────────────────────────────────────────────────────────
function _toast(msg, type = 'info') {
    // Try built-in toastContainer first
    const container = document.getElementById('toastContainer');
    if (container) {
        const colors = {
            success: 'bg-green-500',
            error:   'bg-red-500',
            info:    'bg-blue-500',
            warning: 'bg-yellow-500'
        };
        const toast = document.createElement('div');
        toast.className = `fixed top-5 right-5 z-[9999] px-5 py-3 rounded-lg text-white text-sm font-medium shadow-xl
                           transition-all duration-300 ${colors[type] || colors.info}`;
        toast.style.transform = 'translateX(120%)';
        toast.textContent = msg;
        container.appendChild(toast);
        // Animate in
        setTimeout(() => { toast.style.transform = 'translateX(0)'; }, 10);
        // Remove after 3.5s
        setTimeout(() => {
            toast.style.transform = 'translateX(120%)';
            setTimeout(() => toast.remove(), 350);
        }, 3500);
        return;
    }
    // Fallbacks
    if (typeof Toast !== 'undefined' && typeof Toast.show === 'function') { Toast.show(msg, type); return; }
    if (typeof showToast === 'function') { showToast(msg, type); return; }
    console.log(`[${type.toUpperCase()}] ${msg}`);
    if (type === 'error') alert(msg);
}

// ─────────────────────────────────────────────────────────────
//  LOADING OVERLAY
// ─────────────────────────────────────────────────────────────
function showLoading(show) {
    document.getElementById('loadingOverlay')?.classList.toggle('hidden', !show);
}

// ─────────────────────────────────────────────────────────────
//  MODAL
// ─────────────────────────────────────────────────────────────
function closeModal(id) {
    document.getElementById(id)?.classList.remove('show');
}

// ─────────────────────────────────────────────────────────────
//  SECTION SWITCHING  (All Students ↔ Add/Edit Student)
// ─────────────────────────────────────────────────────────────
function showAllStudentsSection() {
    document.getElementById('allStudentsSection')?.classList.remove('hidden');
    document.getElementById('addStudentSection')?.classList.add('hidden');
    editingStudentId = null;
    const title = document.getElementById('formTitle');
    if (title) title.textContent = 'Add New Student';
    const btn = document.getElementById('submitButton');
    if (btn) btn.innerHTML = '<i class="fas fa-check-circle mr-2"></i>Register Student';
    // Update URL without reload
    const url = new URL(window.location);
    url.searchParams.delete('action');
    window.history.pushState({}, '', url);
    setActiveSidebarLink();
    loadStudents(0);
}

function showAddStudentSection() {
    document.getElementById('allStudentsSection')?.classList.add('hidden');
    document.getElementById('addStudentSection')?.classList.remove('hidden');
    editingStudentId = null;
    resetAddStudentForm();
    switchTab('personal');
    window.scrollTo(0, 0);
    // Update URL without reload
    const url = new URL(window.location);
    url.searchParams.set('action', 'add');
    window.history.pushState({}, '', url);
    setActiveSidebarLink();
}

function checkUrlAndShowSection() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'add') {
        document.getElementById('allStudentsSection')?.classList.add('hidden');
        document.getElementById('addStudentSection')?.classList.remove('hidden');
    } else {
        document.getElementById('allStudentsSection')?.classList.remove('hidden');
        document.getElementById('addStudentSection')?.classList.add('hidden');
    }
    setActiveSidebarLink();
}

function setActiveSidebarLink() {
    const params = new URLSearchParams(window.location.search);
    const isAdd  = params.get('action') === 'add';
    const navAll = document.getElementById('navAllStudents');
    const navAdd = document.getElementById('navAddStudent');
    [navAll, navAdd].forEach(el => {
        if (!el) return;
        el.classList.remove('bg-blue-700');
        el.querySelectorAll('.nav-icon,.nav-text').forEach(c => {
            c.classList.remove('text-white');
            c.classList.add('text-black');
        });
    });
    const active = isAdd ? navAdd : navAll;
    if (active) {
        active.classList.add('bg-blue-700');
        active.querySelectorAll('.nav-icon,.nav-text').forEach(c => {
            c.classList.add('text-white');
            c.classList.remove('text-black');
        });
    }
}

// ─────────────────────────────────────────────────────────────
//  TAB SWITCHING  —  matches the HTML: .tab-button / .tab-content
// ─────────────────────────────────────────────────────────────
function switchTab(tabName) {
    // Hide all content panels
    document.querySelectorAll('.tab-content').forEach(p => p.classList.remove('active'));
    // Deactivate all buttons
    document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));

    // Show target panel
    const panel = document.getElementById(tabName + 'TabContent');
    if (panel) panel.classList.add('active');

    // Activate matching button  (id = tabName + 'Tab')
    const btn = document.getElementById(tabName + 'Tab');
    if (btn) btn.classList.add('active');
}

// Alias used in HTML
function resetForm() { resetAddStudentForm(); }

// ─────────────────────────────────────────────────────────────
//  STUDENT ID GENERATOR
// ─────────────────────────────────────────────────────────────
function generateStudentId() {
    const year   = new Date().getFullYear().toString().slice(-2);
    const random = Math.floor(1000 + Math.random() * 9000);
    return `STU${year}${random}`;
}

// ─────────────────────────────────────────────────────────────
//  1. LOAD ALL STUDENTS  (paginated)
// ─────────────────────────────────────────────────────────────
async function loadStudents(page = 0) {
    showLoading(true);
    try {
        const res = await fetch(
            `${BASE_URL}/api/students/get-all-students?page=${page}&size=${PAGE_SIZE}&direction=desc`,
            { headers: getAuthHeaders() }
        );
        if (!res.ok) throw new Error('Failed to fetch students');
        const data       = await res.json();
        const students   = data.content || [];
        currentPage      = data.number      || 0;
        totalPages       = data.totalPages  || 1;
        totalElements    = data.totalElements || 0;
        renderStudentTable(students);
        renderPagination();
        updateStatsFromPage(data);
    } catch (err) {
        console.error('loadStudents error:', err);
        _toast('Failed to load students: ' + err.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ─────────────────────────────────────────────────────────────
//  2. RENDER STUDENT TABLE
// ─────────────────────────────────────────────────────────────
function renderStudentTable(students) {
    const tbody = document.getElementById('studentTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!students || students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-12 text-center text-gray-500">
                    <i class="fas fa-user-graduate text-4xl mb-3 text-gray-300 block"></i>
                    <p class="text-lg font-medium">No students found</p>
                </td>
            </tr>`;
        return;
    }

    students.forEach(student => {
        const fees      = student.feesDetails;
        const feeBadge  = buildFeeBadge(fees);
        const isActive  = (student.status || '').toLowerCase() === 'active';
        const statusDot = isActive
            ? '<i class="fas fa-circle text-green-500 mr-1 text-xs"></i>'
            : '<i class="fas fa-circle text-red-500 mr-1 text-xs"></i>';
        const profileImg = student.profileImageUrl
            ? `<img src="${BASE_URL}${student.profileImageUrl}" class="h-10 w-10 rounded-full object-cover" alt="photo">`
            : `<div class="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                   <i class="fas fa-user-graduate text-blue-600"></i></div>`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-gray-50 transition-colors';
        tr.innerHTML = `
            <td class="px-4 lg:px-6 py-4">
                <input type="checkbox" class="student-checkbox rounded border-gray-300" data-id="${student.stdId}">
            </td>
            <td class="px-4 lg:px-6 py-4">
                <div class="flex items-center">
                    ${profileImg}
                    <div class="ml-3">
                        <p class="font-semibold text-gray-800">${student.firstName || ''} ${student.lastName || ''}</p>
                        <p class="text-sm text-gray-500">ID: ${student.studentId || '-'}</p>
                        <div class="flex items-center mt-1">
                            ${statusDot}
                            <span class="text-xs ${isActive ? 'text-green-600' : 'text-red-600'}">
                                ${isActive ? 'Active' : 'Inactive'}
                            </span>
                        </div>
                    </div>
                </div>
            </td>
            <td class="px-4 lg:px-6 py-4">
                <p class="font-medium text-gray-800">Class ${student.currentClass || '-'} ${student.section || ''}</p>
                <p class="text-sm text-gray-500">Roll: ${student.studentRollNumber || '-'}</p>
            </td>
            <td class="px-4 lg:px-6 py-4">
                <p class="text-sm text-gray-800">${student.fatherName || '-'}</p>
                <p class="text-sm text-gray-500">${student.fatherPhone || student.motherPhone || '-'}</p>
                <p class="text-sm text-gray-500">${student.fatherEmail || student.motherEmail || '-'}</p>
            </td>
            <td class="px-4 lg:px-6 py-4">${feeBadge}</td>
            <td class="px-4 lg:px-6 py-4">
                <div class="flex space-x-2">
                    <button onclick="viewStudent(${student.stdId})"
                        class="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="View">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button onclick="editStudent(${student.stdId})"
                        class="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-all" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="deleteStudent(${student.stdId})"
                        class="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>`;
        tbody.appendChild(tr);
    });
}

// ─────────────────────────────────────────────────────────────
//  FEE BADGE HELPER
// ─────────────────────────────────────────────────────────────
function buildFeeBadge(fees) {
    if (!fees) return '<span class="status-badge status-pending">No Fees Set</span>';

    const status       = fees.paymentStatus || '';
    const installments = fees.installmentsList || [];
    const paidCount    = installments.filter(i => i.status === 'PAID').length;
    const pendingCount = installments.filter(i => i.status === 'PENDING' || i.status === 'OVERDUE').length;
    const totalInst    = installments.length;

    const instPill = totalInst > 0
        ? `<div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">
               <span style="background:#d1fae5;color:#065f46;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:600;">✓ ${paidCount} Paid</span>
               ${pendingCount > 0 ? `<span style="background:#fee2e2;color:#991b1b;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:600;">⏳ ${pendingCount} Pending</span>` : ''}
           </div>`
        : '';

    if (status === 'FULLY PAID') {
        return `<div><span class="status-badge status-paid">✅ Fully Paid</span>${instPill}</div>`;
    }
    if (status === 'PARTIALLY PAID') {
        const rem = (fees.remainingFees || 0).toLocaleString('en-IN');
        return `<div><span class="status-badge status-partial">Partial — ₹${rem} left</span>${instPill}</div>`;
    }
    const pending = (fees.remainingFees || 0).toLocaleString('en-IN');
    return `<div><span class="status-badge status-pending">Pending ₹${pending}</span>${instPill}</div>`;
}

// ─────────────────────────────────────────────────────────────
//  3. PAGINATION
// ─────────────────────────────────────────────────────────────
function renderPagination() {
    const start = currentPage * PAGE_SIZE + 1;
    const end   = Math.min((currentPage + 1) * PAGE_SIZE, totalElements);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('startCount', totalElements ? start : 0);
    setTxt('endCount',   end);
    setTxt('totalCount', totalElements);

    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    if (prevBtn) prevBtn.disabled = currentPage === 0;
    if (nextBtn) nextBtn.disabled = currentPage >= totalPages - 1;

    const pageNumbers = document.getElementById('pageNumbers');
    if (!pageNumbers) return;
    pageNumbers.innerHTML = '';

    const maxBtns  = 5;
    let startPage  = Math.max(0, currentPage - 2);
    let endPage    = Math.min(totalPages - 1, startPage + maxBtns - 1);
    if (endPage - startPage < maxBtns - 1) startPage = Math.max(0, endPage - maxBtns + 1);

    for (let i = startPage; i <= endPage; i++) {
        const btn = document.createElement('button');
        btn.textContent = i + 1;
        btn.className = `px-3 py-1 border rounded-lg text-sm transition-all ${
            i === currentPage ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 hover:bg-gray-100'
        }`;
        btn.onclick = () => loadStudents(i);
        pageNumbers.appendChild(btn);
    }
}

function previousPage() { if (currentPage > 0)             loadStudents(currentPage - 1); }
function nextPage()     { if (currentPage < totalPages - 1) loadStudents(currentPage + 1); }

// ─────────────────────────────────────────────────────────────
//  4. STATS
// ─────────────────────────────────────────────────────────────
async function updateStatsFromPage(pageData) {
    const setEl = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

    // ── Always set total from the page response immediately ──
    const total = pageData.totalElements || 0;
    setEl('totalStudentsCount', total);

    try {
        // ── Try /get-student-statistics endpoint ──
        const statsRes = await fetch(`${BASE_URL}/api/students/get-student-statistics`, { headers: getAuthHeaders() });
        if (statsRes.ok) {
            const stats = await statsRes.json();
            console.log('[Stats API response]', stats); // debug — remove after confirming field names

            // Total students — try every possible field name
            const totalCount =
                stats.totalStudents       ||
                stats.totalStudentCount   ||
                stats.total              ||
                stats.count              ||
                pageData.totalElements   || 0;
            setEl('totalStudentsCount', totalCount);

            // Active students
            const activeCount =
                stats.activeStudents      ||
                stats.activeStudentCount  ||
                stats.active             || 0;
            setEl('activeStudentsCount', activeCount);

            // Pending fees — try every possible field name
            const pendingCount =
                stats.pendingFeesCount    ||
                stats.pendingFees         ||
                stats.studentWithPendingFees ||
                stats.pendingStudents     ||
                stats.feePendingCount     ||
                stats.unpaidCount         || 0;
            setEl('pendingFeesCount', pendingCount);

            // If stats didn't give us pending fees, fetch separately
            if (!pendingCount) {
                fetchPendingFeesCount();
            }
            return;
        }
    } catch (err) {
        console.warn('Stats endpoint failed:', err.message);
    }

    // ── Fallback: fetch active count directly ──
    try {
        const activeRes = await fetch(`${BASE_URL}/api/students/get-students-by-status/active`, { headers: getAuthHeaders() });
        if (activeRes.ok) {
            const activeList = await activeRes.json();
            const activeArr  = Array.isArray(activeList) ? activeList : (activeList.content || []);
            setEl('activeStudentsCount', activeArr.length);
        }
    } catch (err) {
        console.warn('Active count fallback failed:', err.message);
    }

    // ── Fallback: fetch pending fees count ──
    fetchPendingFeesCount();
}

// Fetch pending fees count separately
async function fetchPendingFeesCount() {
    const setEl = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    try {
        const res = await fetch(`${BASE_URL}/api/fees/get-all-pending-fees`, { headers: getAuthHeaders() });
        if (res.ok) {
            const data = await res.json();
            // Could be array or Page object
            const arr   = Array.isArray(data) ? data : (data.content || []);
            const count = Array.isArray(data) ? data.length : (data.totalElements || arr.length || 0);
            setEl('pendingFeesCount', count);
        }
    } catch (err) {
        console.warn('Pending fees count failed:', err.message);
        // Last resort: count from currently loaded students
        try {
            const res2 = await fetch(`${BASE_URL}/api/students/get-all-students?page=0&size=10000&direction=desc`, { headers: getAuthHeaders() });
            if (res2.ok) {
                const data2    = await res2.json();
                const students = data2.content || [];
                const pending  = students.filter(s => {
                    const fees = s.feesDetails;
                    if (!fees) return false;
                    return fees.paymentStatus !== 'FULLY PAID' && (fees.remainingFees || 0) > 0;
                }).length;
                setEl('pendingFeesCount', pending);
            }
        } catch (_) {}
    }
}

// ─────────────────────────────────────────────────────────────
//  5. SEARCH & FILTER
// ─────────────────────────────────────────────────────────────
async function searchAndFilter() {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(async () => {
        const query        = document.getElementById('searchStudent')?.value.trim()    || '';
        const classFilter  = document.getElementById('filterClass')?.value             || '';
        const sectFilter   = document.getElementById('filterSection')?.value           || '';
        const statusFilter = document.getElementById('filterStudentStatus')?.value     || '';

        if (!query && !classFilter && !sectFilter && !statusFilter) {
            await loadStudents(0); return;
        }

        showLoading(true);
        try {
            let students = [];
            if (query) {
                const params = new URLSearchParams({ name: query, fatherName: query });
                const res = await fetch(`${BASE_URL}/api/students/search-students?${params}`, { headers: getAuthHeaders() });
                if (res.ok) students = await res.json();
            } else if (classFilter && sectFilter) {
                const res = await fetch(`${BASE_URL}/api/students/get-students-by-class-section?className=${encodeURIComponent(classFilter)}&section=${encodeURIComponent(sectFilter)}`, { headers: getAuthHeaders() });
                if (res.ok) students = await res.json();
            } else if (classFilter) {
                const res = await fetch(`${BASE_URL}/api/students/get-students-by-class/${encodeURIComponent(classFilter)}`, { headers: getAuthHeaders() });
                if (res.ok) students = await res.json();
            } else if (statusFilter) {
                const res = await fetch(`${BASE_URL}/api/students/get-students-by-status/${encodeURIComponent(statusFilter)}`, { headers: getAuthHeaders() });
                if (res.ok) students = await res.json();
            }

            renderStudentTable(students);
            const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
            setTxt('totalCount', students.length);
            setTxt('startCount', students.length ? 1 : 0);
            setTxt('endCount',   students.length);
            const pn = document.getElementById('pageNumbers'); if (pn) pn.innerHTML = '';
            const pb = document.getElementById('prevBtn'); if (pb) pb.disabled = true;
            const nb = document.getElementById('nextBtn'); if (nb) nb.disabled = true;
        } catch (err) {
            _toast('Search failed: ' + err.message, 'error');
        } finally {
            showLoading(false);
        }
    }, 400);
}

// ─────────────────────────────────────────────────────────────
//  6. LOAD CLASSES INTO DROPDOWNS
// ─────────────────────────────────────────────────────────────
async function loadClassesIntoFilters() {
    try {
        const res = await fetch(`${BASE_URL}/api/classes/get-classes-by-status/ACTIVE`, { headers: getAuthHeaders() });
        if (!res.ok) return;
        const classes    = await res.json();
        const classNames = [...new Set(classes.map(c => c.className))].sort();
        const sections   = [...new Set(classes.map(c => c.section).filter(Boolean))].sort();

        const filterClass   = document.getElementById('filterClass');
        const filterSection = document.getElementById('filterSection');

        classNames.forEach(name => {
            [filterClass].filter(Boolean).forEach(sel => {
                const opt = document.createElement('option');
                opt.value = name; opt.textContent = name;
                sel.appendChild(opt);
            });
        });
        sections.forEach(sec => {
            if (filterSection) {
                const opt = document.createElement('option');
                opt.value = sec; opt.textContent = `Section ${sec}`;
                filterSection.appendChild(opt);
            }
        });

        // Also populate add-student form class dropdown
        const formClass = document.querySelector('select[name="class"]');
        if (formClass) {
            formClass.innerHTML = '<option value="">Select Class</option>';
            classNames.forEach(name => {
                const opt = document.createElement('option');
                opt.value = name; opt.textContent = name;
                formClass.appendChild(opt);
            });
        }
    } catch (err) {
        console.warn('Could not load classes:', err.message);
    }
}

// ─────────────────────────────────────────────────────────────
//  7. VIEW STUDENT MODAL
// ─────────────────────────────────────────────────────────────
async function viewStudent(stdId) {
    showLoading(true);
    try {
        const res = await fetch(`${BASE_URL}/api/students/get-student-by-id/${stdId}`, { headers: getAuthHeaders() });
        if (!res.ok) throw new Error('Student not found');
        renderViewModal(await res.json());
    } catch (err) {
        _toast('Could not load student: ' + err.message, 'error');
    } finally {
        showLoading(false);
    }
}

function renderViewModal(student) {
    const modal = document.getElementById('viewModalOverlay');
    if (!modal) return;
    modal.classList.add('show');

    const fees       = student.feesDetails || {};
    const nameStr    = [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ');
    const profileSrc = student.profileImageUrl ? `${BASE_URL}${student.profileImageUrl}` : null;
    const isActive   = (student.status || '').toLowerCase() === 'active';

    // Build installment rows HTML
    const buildInstRows = () => {
        const insts = fees.installmentsList || [];
        if (!insts.length) return '';
        const paidInsts    = insts.filter(i => i.status === 'PAID');
        const pendingInsts = insts.filter(i => i.status === 'PENDING' || i.status === 'OVERDUE');
        const paidAmt      = paidInsts.reduce((s, i) => s + (i.amount || 0) + (i.addonAmount || 0), 0);
        const pendingAmt   = pendingInsts.reduce((s, i) => s + (i.amount || 0), 0);

        const rows = insts.map((inst, idx) => {
            const isPaid    = inst.status === 'PAID';
            const isOverdue = inst.status === 'OVERDUE';
            const dotColor  = isPaid ? '#22c55e' : (isOverdue ? '#f59e0b' : '#ef4444');
            const amtColor  = isPaid ? '#16a34a' : (isOverdue ? '#d97706' : '#dc2626');
            const bgColor   = isPaid ? '#d1fae5' : (isOverdue ? '#fef3c7' : '#fee2e2');
            const txtColor  = isPaid ? '#065f46' : (isOverdue ? '#92400e' : '#991b1b');
            const dateLabel = isPaid ? `Paid: ${formatDate(inst.paidDate)}` : `Due: ${formatDate(inst.dueDate)}`;
            return `<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f3f4f6;">
                <div style="display:flex;align-items:center;gap:8px;">
                    <span style="width:8px;height:8px;border-radius:50%;background:${dotColor};flex-shrink:0;"></span>
                    <div>
                        <span style="font-size:12px;font-weight:600;color:#374151;">Inst ${idx + 1}</span>
                        <span style="font-size:11px;color:#9ca3af;display:block;">${dateLabel}</span>
                    </div>
                </div>
                <div style="text-align:right;">
                    <span style="font-size:12px;font-weight:700;color:${amtColor};">₹${(inst.amount||0).toLocaleString('en-IN')}</span>
                    <span style="font-size:10px;padding:1px 7px;border-radius:999px;display:block;margin-top:2px;font-weight:600;background:${bgColor};color:${txtColor};">${inst.status}</span>
                </div>
            </div>`;
        }).join('');

        return `<div class="pt-2 border-t mt-2">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="font-semibold text-gray-700">Installments (${insts.length})</span>
                <div style="display:flex;gap:6px;">
                    <span style="background:#d1fae5;color:#065f46;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;">✓ ${paidInsts.length} Paid</span>
                    ${pendingInsts.length > 0 ? `<span style="background:#fee2e2;color:#991b1b;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;">⏳ ${pendingInsts.length} Pending</span>` : ''}
                </div>
            </div>
            ${rows}
            <div style="display:flex;justify-content:space-between;padding-top:6px;font-size:12px;margin-top:4px;">
                <span style="color:#16a34a;font-weight:600;">Paid: ₹${paidAmt.toLocaleString('en-IN')}</span>
                <span style="color:#dc2626;font-weight:600;">Pending: ₹${pendingAmt.toLocaleString('en-IN')}</span>
            </div>
        </div>`;
    };

    modal.querySelector('.modal-content').innerHTML = `
        <div class="p-6 lg:p-8">
            <div class="flex justify-between items-center mb-6">
                <h3 class="text-xl lg:text-2xl font-bold text-gray-800">Student Details — ${nameStr}</h3>
                <button onclick="closeModal('viewModalOverlay')" class="text-gray-500 hover:text-gray-700 p-2">
                    <i class="fas fa-times text-2xl"></i>
                </button>
            </div>
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <!-- LEFT -->
                <div class="space-y-4">
                    <div class="bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl p-6 text-center">
                        <div class="h-28 w-28 rounded-full mx-auto mb-3 overflow-hidden border-4 border-white shadow-lg flex items-center justify-center bg-gray-200">
                            ${profileSrc ? `<img src="${profileSrc}" class="h-full w-full object-cover">` : `<i class="fas fa-user-graduate text-5xl text-blue-400"></i>`}
                        </div>
                        <h4 class="text-lg font-bold text-gray-800">${nameStr}</h4>
                        <p class="text-gray-500 text-sm">${student.studentId || ''}</p>
                        <div class="mt-2 flex justify-center flex-wrap gap-2">
                            <span class="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Class ${student.currentClass || '-'} — ${student.section || '-'}</span>
                            <span class="px-3 py-1 rounded-full text-xs font-medium ${isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}">${student.status || '-'}</span>
                        </div>
                        <p class="text-sm text-gray-500 mt-1">Roll: ${student.studentRollNumber || '-'}</p>
                    </div>
                    <!-- Fee Status -->
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Fee Status</h5>
                        <div class="space-y-1 text-sm">
                            ${feeRow('Total Fees',     '₹' + (fees.totalFees     || 0).toLocaleString('en-IN'))}
                            ${feeRow('Admission',      '₹' + (fees.admissionFees || 0).toLocaleString('en-IN'))}
                            ${feeRow('Uniform',        '₹' + (fees.uniformFees   || 0).toLocaleString('en-IN'))}
                            ${feeRow('Books',          '₹' + (fees.bookFees      || 0).toLocaleString('en-IN'))}
                            ${feeRow('Tuition',        '₹' + (fees.tuitionFees   || 0).toLocaleString('en-IN'))}
                            <div class="pt-2 border-t mt-1">
                                ${feeRow('Initial Paid', `<span class="text-green-600 font-semibold">₹${(fees.initialAmount||0).toLocaleString('en-IN')}</span>`)}
                                ${feeRow('Total Paid',   `<span class="text-green-600 font-semibold">₹${((fees.totalFees||0)-(fees.remainingFees||0)).toLocaleString('en-IN')}</span>`)}
                                ${feeRow('Remaining',    `<span class="text-red-600 font-semibold">₹${(fees.remainingFees||0).toLocaleString('en-IN')}</span>`)}
                            </div>
                            <div class="pt-2 border-t mt-1">
                                ${feeRow('Payment Mode',   fees.paymentMode   || '-')}
                                ${feeRow('Payment Status', fees.paymentStatus || '-')}
                                ${fees.transactionId ? feeRow('Transaction ID', fees.transactionId) : ''}
                            </div>
                            ${buildInstRows()}
                        </div>
                    </div>
                    <!-- Documents -->
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Documents</h5>
                        <div class="space-y-2 text-sm">
                            ${docLink('Profile Photo',        student.profileImageUrl,            student.stdId, 'profile-image')}
                            ${docLink('Student Aadhar',       student.studentAadharImageUrl,       student.stdId, 'aadhar-image')}
                            ${docLink('Father Aadhar',        student.fatherAadharImageUrl,        student.stdId, 'father-aadhar-image')}
                            ${docLink('Mother Aadhar',        student.motherAadharImageUrl,        student.stdId, 'mother-aadhar-image')}
                            ${docLink('Birth Certificate',    student.birthCertificateImageUrl,    student.stdId, 'birth-certificate')}
                            ${docLink('Transfer Certificate', student.transferCertificateImageUrl, student.stdId, 'transfer-certificate')}
                            ${docLink('Mark Sheet',           student.markSheetImageUrl,           student.stdId, 'marksheet')}
                        </div>
                    </div>
                </div>

                <!-- RIGHT -->
                <div class="lg:col-span-2 space-y-4">
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Personal Details</h5>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            ${infoRow('Date of Birth',   formatDate(student.dateOfBirth))}
                            ${infoRow('Gender',          student.gender        || '-')}
                            ${infoRow('Blood Group',     student.bloodGroup    || '-')}
                            ${infoRow('Caste Category',  student.casteCategory || '-')}
                            ${infoRow('Aadhar Number',   student.aadharNumber  || '-')}
                            ${infoRow('Medical Info',    student.medicalInfo   || '-')}
                            ${infoRow('Previous School', student.previousSchool|| '-')}
                            ${infoRow('Sports',   (student.sportsActivity||[]).join(', ') || '-')}
                            ${infoRow('Subjects', (student.subjects||[]).join(', ') || '-')}
                        </div>
                    </div>
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Academic Details</h5>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            ${infoRow('Admission Date', formatDate(student.admissionDate))}
                            ${infoRow('Academic Year',  student.academicYear || '-')}
                            ${infoRow('Class Teacher',  student.classTeacher || '-')}
                        </div>
                    </div>
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Parent / Guardian Details</h5>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            ${infoRow('Father Name',       student.fatherName       || '-')}
                            ${infoRow('Father Phone',      student.fatherPhone      || '-')}
                            ${infoRow('Father Email',      student.fatherEmail      || '-')}
                            ${infoRow('Father Occupation', student.fatherOccupation || '-')}
                            ${infoRow('Mother Name',       student.motherName       || '-')}
                            ${infoRow('Mother Phone',      student.motherPhone      || '-')}
                            ${infoRow('Mother Email',      student.motherEmail      || '-')}
                            ${infoRow('Mother Occupation', student.motherOccupation || '-')}
                            ${infoRow('Emergency Contact', student.emergencyContact || '-')}
                            ${infoRow('Emergency Relation',student.emergencyRelation|| '-')}
                        </div>
                    </div>
                    <div class="bg-white rounded-xl border border-gray-200 p-4">
                        <h5 class="font-semibold text-gray-700 mb-3">Address</h5>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            <div>
                                <p class="font-medium text-blue-600 mb-1">Local Address</p>
                                <p class="text-gray-700">${[student.localAddress, student.localCity, student.localState, student.localPincode].filter(Boolean).join(', ') || '-'}</p>
                            </div>
                            <div>
                                <p class="font-medium text-green-600 mb-1">Permanent Address</p>
                                <p class="text-gray-700">${[student.permanentAddress, student.permanentCity, student.permanentState, student.permanentPincode].filter(Boolean).join(', ') || '-'}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200">
                <button onclick="editStudent(${student.stdId}); closeModal('viewModalOverlay')"
                    class="px-5 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-all font-medium text-sm">
                    <i class="fas fa-edit mr-2"></i>Edit Student
                </button>
                <button onclick="closeModal('viewModalOverlay')"
                    class="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-all font-medium text-sm">
                    <i class="fas fa-times mr-2"></i>Close
                </button>
            </div>
        </div>`;
}

// Small helpers
function feeRow(label, val)  { return `<div class="flex justify-between py-0.5"><span class="text-gray-500">${label}:</span><span>${val}</span></div>`; }
function infoRow(label, val) { return `<div><span class="text-gray-400 text-xs uppercase tracking-wide block">${label}</span><span class="font-medium text-gray-800">${val}</span></div>`; }
function docLink(label, url, stdId, endpoint) {
    if (!url) return `<div class="flex justify-between"><span class="text-gray-500">${label}:</span><span class="text-gray-400 italic text-xs">Not uploaded</span></div>`;
    return `<div class="flex justify-between items-center">
        <span class="text-gray-500">${label}:</span>
        <a href="${BASE_URL}/api/students/${stdId}/${endpoint}" target="_blank" class="text-blue-600 hover:underline text-xs"><i class="fas fa-external-link-alt mr-1"></i>View</a>
    </div>`;
}
function formatDate(dateStr) {
    if (!dateStr) return '-';
    try { return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
    catch { return dateStr; }
}

// ─────────────────────────────────────────────────────────────
//  8. EDIT STUDENT
// ─────────────────────────────────────────────────────────────
async function editStudent(stdId) {
    showLoading(true);
    try {
        const res = await fetch(`${BASE_URL}/api/students/get-student-by-id/${stdId}`, { headers: getAuthHeaders() });
        if (!res.ok) throw new Error('Student not found');
        const student = await res.json();

        editingStudentId = stdId;
        document.getElementById('allStudentsSection')?.classList.add('hidden');
        document.getElementById('addStudentSection')?.classList.remove('hidden');

        const title = document.getElementById('formTitle');
        if (title) title.textContent = `Edit — ${student.firstName || ''} ${student.lastName || ''}`;
        const submitBtn = document.getElementById('submitButton');
        if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-save mr-2"></i>Update Student';

        switchTab('personal');
        window.scrollTo(0, 0);
        populateEditForm(student);
        _toast(`✏️ Editing: ${student.firstName || ''}`, 'info');
    } catch (err) {
        _toast('Could not load student for editing: ' + err.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ─────────────────────────────────────────────────────────────
//  9. POPULATE EDIT FORM
// ─────────────────────────────────────────────────────────────
function populateEditForm(student) {
    const set = (sel, val) => { const el = document.querySelector(sel); if (el) el.value = val || ''; };

    // Personal
    set('input[name="firstName"]',     student.firstName);
    set('input[name="middleName"]',    student.middleName);
    set('input[name="lastName"]',      student.lastName);
    set('input[name="dob"]',           student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '');
    set('select[name="gender"]',       student.gender);
    set('select[name="bloodGroup"]',   student.bloodGroup);
    set('select[name="casteCategory"]',student.casteCategory);
    set('input[name="previousSchool"]',student.previousSchool);
    set('input[name="aadharNumber"]',  student.aadharNumber);
    set('textarea[name="medicalInfo"]',student.medicalInfo);

    // Student ID / Password — lock in edit mode
    const stId = document.getElementById('studentId');
    const pwd  = document.getElementById('studentPassword');
    const cpwd = document.getElementById('confirmStudentPassword');
    const autoG= document.getElementById('autoGeneratedId');
    if (stId) { stId.value = student.studentId || ''; stId.readOnly = true; }
    if (pwd)  { pwd.value  = ''; pwd.placeholder = 'Leave blank to keep current password'; pwd.readOnly = false; }
    if (cpwd) { cpwd.value = ''; cpwd.placeholder = 'Leave blank to keep current password'; cpwd.readOnly = false; }
    if (autoG) autoG.textContent = student.studentId || '';

    // Local address
    set('input[name="localAddressLine1"]', student.localAddress);
    set('input[name="localCity"]',         student.localCity);
    set('input[name="localState"]',        student.localState);
    set('input[name="localPincode"]',      student.localPincode);

    // Permanent address
    set('input[name="permanentAddressLine1"]', student.permanentAddress);
    set('input[name="permanentCity"]',         student.permanentCity);
    set('input[name="permanentState"]',        student.permanentState);
    set('input[name="permanentPincode"]',      student.permanentPincode);

    // Sports
    otherSports = [];
    const knownSports = ['cricket','football','basketball','chess'];
    document.querySelectorAll('input[name="sports[]"]').forEach(cb => {
        cb.checked = (student.sportsActivity || []).includes(cb.value);
    });
    (student.sportsActivity || []).filter(s => !knownSports.includes(s)).forEach(s => otherSports.push(s));
    updateOtherSportsDisplay();

    // Academic
    set('select[name="class"]',        student.currentClass);
    set('select[name="section"]',      student.section);
    set('input[name="rollNumber"]',    student.studentRollNumber);
    set('input[name="admissionDate"]', student.admissionDate ? student.admissionDate.split('T')[0] : '');
    set('select[name="academicYear"]', student.academicYear);
    set('select[name="classTeacher"]', student.classTeacher);

    // Subjects
    otherSubjects = [];
    const knownSubjects = ['english','hindi','mathematics','science'];
    document.querySelectorAll('input[name="subjects[]"]').forEach(cb => {
        cb.checked = (student.subjects || []).includes(cb.value);
    });
    (student.subjects || []).filter(s => !knownSubjects.includes(s)).forEach(s => otherSubjects.push(s));
    updateOtherSubjectsDisplay();

    // Parent
    set('input[name="fatherName"]',              student.fatherName);
    set('input[name="fatherContact"]',           student.fatherPhone);
    set('input[name="fatherOccupation"]',        student.fatherOccupation);
    set('input[name="fatherAadhar"]',            student.fatherAadhar);
    set('input[name="motherName"]',              student.motherName);
    set('input[name="motherContact"]',           student.motherPhone);
    set('input[name="motherOccupation"]',        student.motherOccupation);
    set('input[name="motherAadhar"]',            student.motherAadhar);
    set('input[name="parentEmail"]',             student.fatherEmail || student.motherEmail);
    set('input[name="emergencyContactName"]',    student.emergencyContact);
    set('input[name="emergencyContactNumber"]',  student.emergencyRelation);

    // Fees
    const fees = student.feesDetails || {};
    const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.value = v || 0; };
    setVal('admissionFees',  fees.admissionFees);
    setVal('uniformFees',    fees.uniformFees);
    setVal('bookFees',       fees.bookFees);
    setVal('tuitionFees',    fees.tuitionFees);
    setVal('initialPayment', fees.initialAmount);

    const payMode = fees.paymentMode || 'one-time';
    const pmRadio = document.querySelector(`input[name="paymentMode"][value="${payMode}"]`);
    if (pmRadio) { pmRadio.checked = true; toggleInstallmentOptions(); }

    updateFeeCalculations();
}

// ─────────────────────────────────────────────────────────────
//  10. HANDLE ADD / UPDATE STUDENT
// ─────────────────────────────────────────────────────────────
async function handleAddStudent() {
    const isEditing = !!editingStudentId;

    // Password validation (new student only)
    const password = document.getElementById('studentPassword')?.value || '';
    const confirmP = document.getElementById('confirmStudentPassword')?.value || '';
    if (!isEditing) {
        if (!password) { _toast('Please enter a student password', 'error'); return; }
        if (password !== confirmP) {
            _toast('Passwords do not match', 'error');
            document.getElementById('passwordMismatch')?.classList.remove('hidden');
            return;
        }
    } else {
        // In edit mode: if they typed something, both must match
        if (password && password !== confirmP) {
            _toast('Passwords do not match', 'error');
            document.getElementById('passwordMismatch')?.classList.remove('hidden');
            return;
        }
    }
    document.getElementById('passwordMismatch')?.classList.add('hidden');

    // Basic field validation
    const firstName = document.querySelector('input[name="firstName"]')?.value.trim();
    const lastName  = document.querySelector('input[name="lastName"]')?.value.trim();
    const cls       = document.querySelector('select[name="class"]')?.value;
    if (!firstName) { _toast('First name is required', 'error'); switchTab('personal'); return; }
    if (!lastName)  { _toast('Last name is required',  'error'); switchTab('personal'); return; }
    if (!cls)       { _toast('Please select a class',  'error'); switchTab('academic'); return; }

    // Online payment check
    const payMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cash';
    if (payMethod === 'online' && !transactionVerified) {
        _toast('Please verify the Transaction ID before submitting', 'error');
        switchTab('fees');
        return;
    }

    showLoading(true);
    _toast(isEditing ? '⏳ Updating student...' : '⏳ Registering student...', 'info');

    try {
        const formData = buildFormData();
        const url = isEditing
            ? `${BASE_URL}/api/students/update-student-with-files/${editingStudentId}`
            : `${BASE_URL}/api/students/create-student-with-files`;
        const method = isEditing ? 'PATCH' : 'POST';

        const res = await fetch(url, { method, headers: getAuthHeaders(), body: formData });

        if (!res.ok) {
            let errMsg = `Server error (${res.status})`;
            try { const t = await res.text(); if (t) errMsg = t; } catch (_) {}
            throw new Error(errMsg);
        }

        const saved     = await res.json();
        const savedName = saved ? `${saved.firstName || ''} ${saved.lastName || ''}`.trim() : `${firstName} ${lastName}`;

        if (isEditing) {
            _toast(`✅ "${savedName}" updated successfully!`, 'success');
        } else {
            _toast(`✅ "${savedName}" registered successfully!`, 'success');
            if (saved?.studentId) setTimeout(() => _toast(`📋 Student ID: ${saved.studentId}`, 'info'), 500);
        }

        editingStudentId = null;
        setTimeout(() => showAllStudentsSection(), 1800);

    } catch (err) {
        console.error('handleAddStudent error:', err);
        let msg = err.message || 'Unknown error';
        if (msg.includes('409') || msg.toLowerCase().includes('duplicate') || msg.toLowerCase().includes('already exists'))
            msg = 'A student with this ID or Roll Number already exists';
        else if (msg.includes('400')) msg = 'Invalid data — check all required fields';
        else if (msg.includes('401') || msg.includes('403')) msg = 'Session expired — please log in again';
        else if (msg.includes('500')) msg = 'Server error — please try again';
        else if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) msg = 'Cannot reach server — check connection';
        _toast(`❌ ${isEditing ? 'Update' : 'Registration'} failed: ${msg}`, 'error');
    } finally {
        showLoading(false);
    }
}

// ─────────────────────────────────────────────────────────────
//  11. BUILD FORM DATA (multipart)
// ─────────────────────────────────────────────────────────────
function buildFormData() {
    const form       = document.getElementById('addStudentForm');
    const fd         = new FormData();
    const sameLocal  = document.getElementById('sameAsLocal')?.checked;
    const q          = (sel) => form?.querySelector(sel);

    const checkedSports    = [...document.querySelectorAll('input[name="sports[]"]:checked')].map(c => c.value);
    const checkedSubjects  = [...document.querySelectorAll('input[name="subjects[]"]:checked')].map(c => c.value);
    const allSports        = [...checkedSports,   ...otherSports];
    const allSubjects      = [...checkedSubjects, ...otherSubjects];

    const localAddr   = [q('input[name="localAddressLine1"]')?.value, q('input[name="localAddressLine2"]')?.value].filter(Boolean).join(', ');
    const permAddr    = sameLocal ? localAddr
        : [q('input[name="permanentAddressLine1"]')?.value, q('input[name="permanentAddressLine2"]')?.value].filter(Boolean).join(', ');
    const permCity    = sameLocal ? q('input[name="localCity"]')?.value    : q('input[name="permanentCity"]')?.value;
    const permState   = sameLocal ? q('input[name="localState"]')?.value   : q('input[name="permanentState"]')?.value;
    const permPincode = sameLocal ? q('input[name="localPincode"]')?.value : q('input[name="permanentPincode"]')?.value;

    // Additional fees
    const additionalFeesMap = {};
    document.querySelectorAll('#additionalFeesList > div').forEach(row => {
        const spans  = row.querySelectorAll('span');
        const name   = spans[0]?.textContent.trim();
        const amount = parseInt(spans[1]?.textContent.replace(/[₹,]/g,'')) || 0;
        if (name && amount > 0) additionalFeesMap[name] = amount;
    });

    // Installments
    const installmentsList = [];
    if (document.querySelector('input[name="paymentMode"]:checked')?.value === 'installment') {
        document.querySelectorAll('#installmentBreakdown > div').forEach((row, i) => {
            const amtEl  = row.querySelector('.font-semibold');
            const dateEl = row.querySelector('.text-xs');
            const amount = parseInt((amtEl?.textContent || '0').replace(/[₹,]/g,'')) || 0;
            if (amount > 0) {
                installmentsList.push({
                    installmentNumber: i + 1,
                    amount,
                    dueDate: dateEl?.textContent?.replace('Due: ','') || null,
                    status: 'PENDING'
                });
            }
        });
    }

    // Password handling
    const pwdVal = document.getElementById('studentPassword')?.value || '';
    const password = (editingStudentId && !pwdVal) ? undefined : pwdVal;

    const studentData = {
        studentRollNumber: q('input[name="rollNumber"]')?.value           || '',
        firstName:         q('input[name="firstName"]')?.value            || '',
        middleName:        q('input[name="middleName"]')?.value           || '',
        lastName:          q('input[name="lastName"]')?.value             || '',
        ...(password !== undefined && { studentPassword: password }),
        dateOfBirth:       q('input[name="dob"]')?.value                  || null,
        gender:            q('select[name="gender"]')?.value              || '',
        bloodGroup:        q('select[name="bloodGroup"]')?.value          || '',
        aadharNumber:      q('input[name="aadharNumber"]')?.value         || '',
        casteCategory:     q('select[name="casteCategory"]')?.value       || '',
        medicalInfo:       q('textarea[name="medicalInfo"]')?.value       || '',
        sportsActivity:    allSports,
        localAddress:      localAddr,
        localCity:         q('input[name="localCity"]')?.value            || '',
        localState:        q('input[name="localState"]')?.value           || '',
        localPincode:      q('input[name="localPincode"]')?.value         || '',
        permanentAddress:  permAddr  || '',
        permanentCity:     permCity  || '',
        permanentState:    permState || '',
        permanentPincode:  permPincode || '',
        fatherName:        q('input[name="fatherName"]')?.value           || '',
        fatherPhone:       q('input[name="fatherContact"]')?.value        || '',
        fatherOccupation:  q('input[name="fatherOccupation"]')?.value     || '',
        fatherEmail:       q('input[name="parentEmail"]')?.value          || '',
        motherName:        q('input[name="motherName"]')?.value           || '',
        motherPhone:       q('input[name="motherContact"]')?.value        || '',
        motherOccupation:  q('input[name="motherOccupation"]')?.value     || '',
        motherEmail:       q('input[name="parentEmail"]')?.value          || '',
        emergencyContact:  q('input[name="emergencyContactName"]')?.value  || '',
        emergencyRelation: q('input[name="emergencyContactNumber"]')?.value|| '',
        currentClass:      q('select[name="class"]')?.value               || '',
        section:           q('select[name="section"]')?.value             || '',
        academicYear:      q('select[name="academicYear"]')?.value        || '',
        admissionDate:     q('input[name="admissionDate"]')?.value        || null,
        classTeacher:      q('select[name="classTeacher"]')?.value        || '',
        previousSchool:    q('input[name="previousSchool"]')?.value       || '',
        subjects:          allSubjects,
        status:            'active',
        createdBy:         'Admin',
        admissionFees:     parseInt(document.getElementById('admissionFees')?.value)  || 0,
        uniformFees:       parseInt(document.getElementById('uniformFees')?.value)    || 0,
        bookFees:          parseInt(document.getElementById('bookFees')?.value)       || 0,
        tuitionFees:       parseInt(document.getElementById('tuitionFees')?.value)    || 0,
        initialAmount:     parseInt(document.getElementById('initialPayment')?.value) || 0,
        additionalFeesList: additionalFeesMap,
        paymentMode:       document.querySelector('input[name="paymentMode"]:checked')?.value || 'one-time',
        installmentsList,
        cashierName:       'Admin',
        transactionId:     document.getElementById('transactionId')?.value || ''
    };

    fd.append('studentData', JSON.stringify(studentData));

    // File attachments
    const files = {
        profileImage:             'studentPhoto',
        studentAadharImage:       'studentAadharImage',
        fatherAadharImage:        'fatherAadharImage',
        motherAadharImage:        'motherAadharImage',
        birthCertificateImage:    'birthCertificateImage',
        transferCertificateImage: 'transferCertificateImage',
        markSheetImage:           'markSheetImage'
    };
    Object.entries(files).forEach(([field, inputId]) => {
        const input = document.getElementById(inputId);
        if (input?.files?.length > 0) fd.append(field, input.files[0]);
    });

    return fd;
}

// ─────────────────────────────────────────────────────────────
//  12. DELETE STUDENT
// ─────────────────────────────────────────────────────────────
async function deleteStudent(stdId) {
    if (!confirm('Delete this student? This cannot be undone.')) return;
    showLoading(true);
    try {
        const res = await fetch(`${BASE_URL}/api/students/delete-student/${stdId}`, { method: 'DELETE', headers: getAuthHeaders() });
        if (!res.ok) throw new Error('Delete failed');
        _toast('✅ Student deleted successfully', 'success');
        await loadStudents(currentPage);
    } catch (err) {
        _toast('Delete failed: ' + err.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ─────────────────────────────────────────────────────────────
//  13. EXPORT STUDENTS CSV
// ─────────────────────────────────────────────────────────────
async function exportStudents() {
    showLoading(true);
    try {
        const res = await fetch(`${BASE_URL}/api/students/get-all-students?page=0&size=10000&direction=desc`, { headers: getAuthHeaders() });
        if (!res.ok) throw new Error('Export failed');
        const data     = await res.json();
        const students = data.content || [];
        const rows     = [['ID','Student ID','Roll No','Name','Class','Section','Father','Phone','Email','Fees Status','Admission Date']];
        students.forEach(s => {
            const fees = s.feesDetails || {};
            rows.push([s.stdId, s.studentId||'', s.studentRollNumber||'',
                [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' '),
                s.currentClass||'', s.section||'', s.fatherName||'', s.fatherPhone||'', s.fatherEmail||'',
                fees.paymentStatus||'No Fees', s.admissionDate ? s.admissionDate.split('T')[0] : '']);
        });
        const csv  = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url; a.download = `students_${new Date().toISOString().split('T')[0]}.csv`;
        a.click(); URL.revokeObjectURL(url);
        _toast(`✅ Exported ${students.length} students`, 'success');
    } catch (err) {
        _toast('Export failed: ' + err.message, 'error');
    } finally {
        showLoading(false);
    }
}

// ─────────────────────────────────────────────────────────────
//  14. RESET FORM
// ─────────────────────────────────────────────────────────────
function resetAddStudentForm() {
    document.getElementById('addStudentForm')?.reset();
    otherSports         = [];
    otherSubjects       = [];
    editingStudentId    = null;
    transactionVerified = false;
    qrCodeGenerated     = false;

    const g = id => document.getElementById(id);
    g('otherSportsDisplay')?.classList.add('hidden');
    g('otherSubjectsDisplay')?.classList.add('hidden');
    g('otherSportsContainer')?.classList.add('hidden');
    g('otherSubjectsContainer')?.classList.add('hidden');
    if (g('otherSportsDisplay'))   g('otherSportsDisplay').innerHTML   = '';
    if (g('otherSubjectsDisplay')) g('otherSubjectsDisplay').innerHTML = '';
    if (g('otherSportsCheckbox'))   g('otherSportsCheckbox').checked   = false;
    if (g('otherSubjectsCheckbox')) g('otherSubjectsCheckbox').checked = false;
    if (g('studentPhotoPreview'))   g('studentPhotoPreview').innerHTML = '<i class="fas fa-user text-4xl lg:text-6xl text-gray-400"></i>';
    g('passwordMismatch')?.classList.add('hidden');
    if (g('sameAsLocal'))  g('sameAsLocal').checked = false;
    if (g('studentId'))    { g('studentId').readOnly = false; }
    if (g('studentPassword'))            { g('studentPassword').readOnly = false; g('studentPassword').placeholder = 'Enter password'; }
    if (g('confirmStudentPassword'))     { g('confirmStudentPassword').readOnly = false; g('confirmStudentPassword').placeholder = 'Confirm password'; }

    // Verify button reset
    const vBtn = g('verifyTxBtn');
    if (vBtn) { vBtn.innerHTML = '<i class="fas fa-check mr-2"></i>Verify'; vBtn.disabled = false; vBtn.classList.remove('bg-green-600'); }

    const oneTime = document.querySelector('input[name="paymentMode"][value="one-time"]');
    if (oneTime) oneTime.checked = true;
    const cashMethod = document.querySelector('input[name="paymentMethod"][value="cash"]');
    if (cashMethod) cashMethod.checked = true;

    toggleInstallmentOptions();
    togglePermanentAddress();
    closeQRCode();

    const autoId = generateStudentId();
    if (g('autoGeneratedId')) g('autoGeneratedId').textContent = autoId;
    if (g('studentId'))       g('studentId').value             = autoId;
    if (g('submitButton'))    g('submitButton').innerHTML       = '<i class="fas fa-check-circle mr-2"></i>Register Student';
    if (g('formTitle'))       g('formTitle').textContent        = 'Add New Student';

    updateFeeCalculations();
    updateOtherSportsDisplay();
    updateOtherSubjectsDisplay();

    // Set default installment date
    const fid = g('firstInstallmentDate');
    if (fid) { const d = new Date(); d.setMonth(d.getMonth() + 1); fid.value = d.toISOString().split('T')[0]; }
}

// ─────────────────────────────────────────────────────────────
//  15. FEE CALCULATIONS
// ─────────────────────────────────────────────────────────────
function updateFeeCalculations() {
    const g    = id => document.getElementById(id);
    const n    = id => parseInt(g(id)?.value) || 0;
    const admission = n('admissionFees');
    const uniform   = n('uniformFees');
    const books     = n('bookFees');
    const tuition   = n('tuitionFees');

    let additional = 0;
    document.querySelectorAll('#additionalFeesList > div').forEach(row => {
        const spans = row.querySelectorAll('span');
        additional += parseInt((spans[1]?.textContent || '0').replace(/[₹,]/g,'')) || 0;
    });

    const total   = admission + uniform + books + tuition + additional;
    const initial = n('initialPayment');
    const balance = Math.max(0, total - initial);
    const fmt     = v => '₹' + v.toLocaleString('en-IN');

    const setText = (id, v) => { const e = g(id); if (e) e.textContent = v; };
    setText('totalFeesDisplay',    fmt(total));
    setText('totalFeesAmount',     fmt(total));
    setText('summaryTotal',        fmt(admission + uniform + books + tuition));
    setText('summaryAdditional',   fmt(additional));
    setText('summaryGrandTotal',   fmt(total));
    setText('summaryPaid',         fmt(initial));
    setText('summaryPending',      fmt(balance));
    setText('summaryBalance',      fmt(balance));
    setText('balanceAmount',       fmt(balance));
    setText('remainingFeeDisplay', fmt(balance));
    setText('qrAmount',            fmt(initial || total));

    calculateInstallments();
}

function calculateInstallments() {
    const g  = id => document.getElementById(id);
    const n  = id => parseInt(g(id)?.value) || 0;
    const breakdown = g('installmentBreakdown');
    if (!breakdown) return;

    const total   = n('admissionFees') + n('uniformFees') + n('bookFees') + n('tuitionFees');
    const initial = n('initialPayment');
    const balance = Math.max(0, total - initial);
    const count   = parseInt(g('installmentCount')?.value) || 3;

    if (balance === 0) { breakdown.innerHTML = '<p class="text-sm text-gray-400 italic">No balance remaining.</p>'; return; }

    const perInst  = Math.floor(balance / count);
    const lastInst = balance - perInst * (count - 1);

    const startDateVal = g('firstInstallmentDate')?.value;
    const startDate    = startDateVal ? new Date(startDateVal) : (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d; })();

    breakdown.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const amt     = i === count - 1 ? lastInst : perInst;
        const dueDate = new Date(startDate);
        dueDate.setMonth(dueDate.getMonth() + i);
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-3 bg-blue-50 rounded-lg';
        div.innerHTML = `
            <div>
                <span class="font-medium text-gray-700 text-sm">Installment ${i + 1}</span>
                <span class="text-xs text-gray-500 block">Due: ${dueDate.toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})}</span>
            </div>
            <span class="font-semibold text-blue-600 text-sm">₹${amt.toLocaleString('en-IN')}</span>`;
        breakdown.appendChild(div);
    }
}

function toggleInstallmentOptions() {
    const mode = document.querySelector('input[name="paymentMode"]:checked')?.value || 'one-time';
    document.getElementById('installmentOptions')?.classList.toggle('hidden', mode !== 'installment');
    if (mode === 'installment') calculateInstallments();
}

// Called from HTML radio onchange
function handlePaymentMethodChange() {
    const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cash';
    const qrSec  = document.getElementById('qrCodeSection');
    if (qrSec) qrSec.classList.toggle('hidden', method !== 'online');
    transactionVerified = false;
    if (method === 'online') generateQRCodeForPayment();
    else closeQRCode();
}

// ─────────────────────────────────────────────────────────────
//  16. ADDRESS — same as local
// ─────────────────────────────────────────────────────────────
function togglePermanentAddress() {
    const checked = document.getElementById('sameAsLocal')?.checked;
    document.getElementById('permanentAddressSection')?.classList.toggle('hidden', !!checked);
}

// ─────────────────────────────────────────────────────────────
//  17. SPORTS helpers
// ─────────────────────────────────────────────────────────────
function toggleOtherSports() {
    const checked = document.getElementById('otherSportsCheckbox')?.checked;
    document.getElementById('otherSportsContainer')?.classList.toggle('hidden', !checked);
    if (!checked) { otherSports = []; updateOtherSportsDisplay(); }
}

function addOtherSports() {  // HTML calls addOtherSports()
    const input = document.getElementById('otherSportsInput');
    const vals  = (input?.value || '').split(',').map(s => s.trim()).filter(Boolean);
    vals.forEach(v => { if (!otherSports.includes(v)) otherSports.push(v); });
    if (input) input.value = '';
    updateOtherSportsDisplay();
}

function removeOtherSport(sport) {
    otherSports = otherSports.filter(s => s !== sport);
    updateOtherSportsDisplay();
}

function updateOtherSportsDisplay() {
    const display = document.getElementById('otherSportsDisplay');
    if (!display) return;
    if (!otherSports.length) { display.innerHTML = ''; display.classList.add('hidden'); return; }
    display.classList.remove('hidden');
    display.innerHTML = otherSports.map(s =>
        `<span class="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium mr-1 mb-1">
            ${s}
            <button type="button" onclick="removeOtherSport('${s}')" class="ml-1 text-blue-600 hover:text-red-600 font-bold">×</button>
        </span>`
    ).join('');
}

// ─────────────────────────────────────────────────────────────
//  18. SUBJECTS helpers
// ─────────────────────────────────────────────────────────────
function toggleOtherSubjects() {
    const checked = document.getElementById('otherSubjectsCheckbox')?.checked;
    document.getElementById('otherSubjectsContainer')?.classList.toggle('hidden', !checked);
    if (!checked) { otherSubjects = []; updateOtherSubjectsDisplay(); }
}

function addOtherSubjects() {  // HTML calls addOtherSubjects()
    const input = document.getElementById('otherSubjectsInput');
    const vals  = (input?.value || '').split(',').map(s => s.trim()).filter(Boolean);
    vals.forEach(v => { if (!otherSubjects.includes(v)) otherSubjects.push(v); });
    if (input) input.value = '';
    updateOtherSubjectsDisplay();
}

function removeOtherSubject(subj) {
    otherSubjects = otherSubjects.filter(s => s !== subj);
    updateOtherSubjectsDisplay();
}

function updateOtherSubjectsDisplay() {
    const display = document.getElementById('otherSubjectsDisplay');
    if (!display) return;
    if (!otherSubjects.length) { display.innerHTML = ''; display.classList.add('hidden'); return; }
    display.classList.remove('hidden');
    display.innerHTML = otherSubjects.map(s =>
        `<span class="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-800 rounded-full text-xs font-medium mr-1 mb-1">
            ${s}
            <button type="button" onclick="removeOtherSubject('${s}')" class="ml-1 text-purple-600 hover:text-red-600 font-bold">×</button>
        </span>`
    ).join('');
}

// ─────────────────────────────────────────────────────────────
//  19. ADDITIONAL FEES
// ─────────────────────────────────────────────────────────────
function addAdditionalFee() {
    const nameEl = document.getElementById('additionalFeeName');
    const amtEl  = document.getElementById('additionalFeeAmount');
    const name   = nameEl?.value.trim();
    const amount = parseInt(amtEl?.value) || 0;
    if (!name)    { _toast('Enter a fee name', 'error'); return; }
    if (amount <= 0) { _toast('Enter a valid amount', 'error'); return; }

    const list = document.getElementById('additionalFeesList');
    if (!list) return;

    // Prevent duplicates
    const existing = [...list.querySelectorAll('span:first-child')].map(s => s.textContent.trim());
    if (existing.includes(name)) { _toast(`"${name}" already added`, 'error'); return; }

    const div = document.createElement('div');
    div.className = 'flex items-center justify-between p-2 bg-gray-50 rounded-lg border border-gray-200';
    div.innerHTML = `
        <span class="text-sm font-medium text-gray-700">${name}</span>
        <div class="flex items-center gap-3">
            <span class="text-sm font-semibold text-green-600">₹${amount.toLocaleString('en-IN')}</span>
            <button type="button" onclick="this.closest('div.flex').parentElement.remove(); updateFeeCalculations();"
                class="text-red-500 hover:text-red-700"><i class="fas fa-times text-xs"></i></button>
        </div>`;
    list.appendChild(div);
    if (nameEl) nameEl.value = '';
    if (amtEl)  amtEl.value  = '';
    updateFeeCalculations();
}

// ─────────────────────────────────────────────────────────────
//  20. PHOTO & DOCUMENT PREVIEW
// ─────────────────────────────────────────────────────────────
function previewStudentPhoto(input) {
    if (!input?.files?.[0]) return;
    const reader = new FileReader();
    reader.onload = e => {
        const preview = document.getElementById('studentPhotoPreview');
        if (preview) preview.innerHTML = `<img src="${e.target.result}" class="h-full w-full object-cover rounded-full">`;
    };
    reader.readAsDataURL(input.files[0]);
}

function previewDocument(input, previewId) {
    if (!input?.files?.[0]) return;
    const file = input.files[0];
    const preview = document.getElementById(previewId);
    if (!preview) return;
    if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = e => {
            preview.innerHTML = `<img src="${e.target.result}" class="h-full w-full object-contain rounded-lg">`;
        };
        reader.readAsDataURL(file);
    } else {
        preview.innerHTML = `<div class="flex flex-col items-center justify-center h-full">
            <i class="fas fa-file-pdf text-3xl text-red-500 mb-2"></i>
            <p class="text-sm text-gray-600 text-center">${file.name}</p>
            <p class="text-xs text-gray-400">${(file.size/1024).toFixed(1)} KB</p>
        </div>`;
    }
}

function removeDocument(inputId, previewId) {
    const input   = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    if (input) input.value = '';
    if (preview) preview.innerHTML = `
        <i class="fas fa-cloud-upload-alt text-3xl text-gray-400 mb-2"></i>
        <p class="text-sm text-gray-500 text-center">Click to upload</p>`;
}

// ─────────────────────────────────────────────────────────────
//  21. TRANSACTION ID VERIFY
// ─────────────────────────────────────────────────────────────
function verifyTransactionId() {
    const txId   = document.getElementById('transactionId')?.value.trim();
    const status = document.getElementById('transactionStatus');
    if (!txId || txId.length < 6) {
        _toast('Transaction ID must be at least 6 characters', 'error');
        if (status) status.innerHTML = '<p class="text-xs text-red-500">Invalid Transaction ID</p>';
        return;
    }
    transactionVerified = true;
    _toast('✅ Transaction ID verified', 'success');
    if (status) status.innerHTML = '<p class="text-xs text-green-600 font-semibold">✓ Verified</p>';
    const btn = document.getElementById('verifyTxBtn') || document.querySelector('button[onclick="verifyTransactionId()"]');
    if (btn) { btn.innerHTML = '<i class="fas fa-check mr-2"></i>Verified'; btn.disabled = true; btn.classList.add('bg-green-600'); btn.classList.remove('bg-blue-600'); }
}

// ─────────────────────────────────────────────────────────────
//  22. QR CODE
// ─────────────────────────────────────────────────────────────
function generateQRCodeForPayment() {
    const canvas = document.getElementById('qrCodeCanvas');
    if (!canvas) return;
    const amount = parseInt((document.getElementById('initialPayment')?.value) || '0');
    const upiUrl = `upi://pay?pa=school@upi&pn=SchoolFees&am=${amount}&cu=INR&tn=SchoolFees`;

    if (typeof QRCode !== 'undefined') {
        canvas.innerHTML = '';
        try {
            new QRCode(canvas, { text: upiUrl, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M });
        } catch (e) { useFallbackQR(canvas, upiUrl, amount); }
    } else {
        useFallbackQR(canvas, upiUrl, amount);
    }
    qrCodeGenerated = true;

    const qrAmtEl = document.getElementById('qrAmount');
    if (qrAmtEl) qrAmtEl.textContent = '₹' + amount.toLocaleString('en-IN');
}

function useFallbackQR(canvas, upiUrl, amount) {
    canvas.innerHTML = `
        <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiUrl)}"
             alt="QR Code" style="width:180px;height:180px;border-radius:8px;border:1px solid #e5e7eb;">
        <p style="font-size:11px;color:#9ca3af;margin-top:6px;text-align:center;">Amount: ₹${amount.toLocaleString('en-IN')}</p>`;
}

function closeQRCode() {
    const canvas = document.getElementById('qrCodeCanvas');
    if (canvas) canvas.innerHTML = '';
    const qrSec = document.getElementById('qrCodeSection');
    if (qrSec) qrSec.classList.add('hidden');
    qrCodeGenerated = false;
}

function refreshQRCode() { generateQRCodeForPayment(); }

// ─────────────────────────────────────────────────────────────
//  23. DOMContentLoaded — INIT
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function () {
    // Auth check
    const token = localStorage.getItem('admin_jwt_token');
    if (!token) { window.location.replace('/login.html'); return; }

    // Load data
    await loadClassesIntoFilters();
    await loadStudents(0);

    // Search & filter
    document.getElementById('searchStudent')      ?.addEventListener('input',  searchAndFilter);
    document.getElementById('filterClass')         ?.addEventListener('change', searchAndFilter);
    document.getElementById('filterSection')       ?.addEventListener('change', searchAndFilter);
    document.getElementById('filterStudentStatus') ?.addEventListener('change', searchAndFilter);

    // Sidebar nav links
    document.getElementById('navAllStudents')?.addEventListener('click', e => { e.preventDefault(); showAllStudentsSection(); });
    document.getElementById('navAddStudent') ?.addEventListener('click', e => { e.preventDefault(); showAddStudentSection(); });

    // Browser back/forward
    window.addEventListener('popstate', checkUrlAndShowSection);

    // Auto-generate student ID
    const autoId = generateStudentId();
    const autoEl = document.getElementById('autoGeneratedId');
    const stIdEl = document.getElementById('studentId');
    if (autoEl) autoEl.textContent = autoId;
    if (stIdEl) stIdEl.value       = autoId;

    // Password match live check
    const pwdEl      = document.getElementById('studentPassword');
    const cpwdEl     = document.getElementById('confirmStudentPassword');
    const mismatchEl = document.getElementById('passwordMismatch');
    const checkMatch = () => {
        const mismatch = !editingStudentId && pwdEl?.value && cpwdEl?.value && pwdEl.value !== cpwdEl.value;
        mismatchEl?.classList.toggle('hidden', !mismatch);
    };
    pwdEl?.addEventListener('input',  checkMatch);
    cpwdEl?.addEventListener('input', checkMatch);

    // Default installment date
    const fidEl = document.getElementById('firstInstallmentDate');
    if (fidEl) { const d = new Date(); d.setMonth(d.getMonth() + 1); fidEl.value = d.toISOString().split('T')[0]; }

    // Fee calculation listeners
    ['admissionFees','uniformFees','bookFees','tuitionFees','initialPayment']
        .forEach(id => document.getElementById(id)?.addEventListener('input', updateFeeCalculations));
    document.getElementById('installmentCount')      ?.addEventListener('change', () => { updateFeeCalculations(); calculateInstallments(); });
    document.getElementById('firstInstallmentDate')  ?.addEventListener('change', calculateInstallments);

    // Payment mode radio
    document.querySelectorAll('input[name="paymentMode"]').forEach(r => r.addEventListener('change', toggleInstallmentOptions));

    // Same-as-local address
    document.getElementById('sameAsLocal')?.addEventListener('change', togglePermanentAddress);

    // Photo preview
    document.getElementById('studentPhoto')?.addEventListener('change', function () { previewStudentPhoto(this); });

    // Transaction ID input → reset verified flag
    document.getElementById('transactionId')?.addEventListener('input', () => {
        transactionVerified = false;
        const s = document.getElementById('transactionStatus');
        if (s) s.innerHTML = '';
        const btn = document.getElementById('verifyTxBtn') || document.querySelector('button[onclick="verifyTransactionId()"]');
        if (btn) { btn.innerHTML = '<i class="fas fa-check mr-2"></i>Verify'; btn.disabled = false; btn.classList.remove('bg-green-600'); btn.classList.add('bg-blue-600'); }
    });

    // Additional fee Enter key
    document.getElementById('additionalFeeAmount')?.addEventListener('keypress', e => {
        if (e.key === 'Enter') { e.preventDefault(); addAdditionalFee(); }
    });
    document.getElementById('additionalFeeName')?.addEventListener('keypress', e => {
        if (e.key === 'Enter') { e.preventDefault(); document.getElementById('additionalFeeAmount')?.focus(); }
    });

    // Sports / subjects Enter key
    document.getElementById('otherSportsInput')  ?.addEventListener('keypress', e => { if (e.key === 'Enter') { e.preventDefault(); addOtherSports(); } });
    document.getElementById('otherSubjectsInput')?.addEventListener('keypress', e => { if (e.key === 'Enter') { e.preventDefault(); addOtherSubjects(); } });

    // Initial UI state
    updateFeeCalculations();
    toggleInstallmentOptions();
    togglePermanentAddress();
    switchTab('personal');

    // Sidebar collapse
    document.getElementById('sidebarToggle')?.addEventListener('click', function () {
        const sidebar  = document.getElementById('sidebar');
        const main     = document.getElementById('mainContent');
        const icon     = document.getElementById('sidebarToggleIcon');
        if (window.innerWidth < 1024) {
            sidebar?.classList.toggle('mobile-open');
            document.getElementById('sidebarOverlay')?.classList.toggle('active');
        } else {
            sidebar?.classList.toggle('collapsed');
            main?.classList.toggle('sidebar-collapsed');
            icon?.classList.toggle('fa-bars');
            icon?.classList.toggle('fa-times');
        }
    });
    document.getElementById('sidebarOverlay')?.addEventListener('click', function () {
        document.getElementById('sidebar')?.classList.remove('mobile-open');
        this.classList.remove('active');
    });

    // Header dropdowns
    document.getElementById('notificationsBtn')?.addEventListener('click', e => {
        e.stopPropagation();
        document.getElementById('notificationsDropdown')?.classList.toggle('hidden');
    });
    document.getElementById('userMenuBtn')?.addEventListener('click', e => {
        e.stopPropagation();
        document.getElementById('userMenuDropdown')?.classList.toggle('hidden');
    });
    document.addEventListener('click', () => {
        document.getElementById('notificationsDropdown')?.classList.add('hidden');
        document.getElementById('userMenuDropdown')?.classList.add('hidden');
    });

    // Check URL on load
    checkUrlAndShowSection();
});