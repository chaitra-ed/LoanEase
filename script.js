/* =====================================================================
   LoanEase – Loan EMI Calculator
   script.js

   This is a FRONTEND-ONLY project. There is no server and no database.
     - Demonstration accounts and calculation history are kept in the
       browser's LocalStorage (LocalStorage is NOT a database).
     - The login session is kept in sessionStorage (cleared when the
       browser tab is closed).
     - Passwords are never stored as plain text. They are hashed with the
       Web Crypto API (PBKDF2 + SHA-256 + a random salt).

   Sections:
     1.  Constants
     2.  Element references
     3.  Storage helpers
     4.  Users and session
     5.  Password hashing (Web Crypto API)
     6.  Formatting helpers (Indian Rupee)
     7.  Validation helpers
     8.  Loan mathematics
     9.  Calculation history storage
     10. UI helpers (toast, views, menus, sidebar)
     11. Navigation and route protection
     12. Registration, login and logout
     13. EMI Calculator module
     14. EMI Analysis module (Chart.js)
     15. Loan Comparison module
     16. History module
     17. Amortization Schedule module and CSV download
     18. Dashboard module
     19. Profile module
     20. Event listeners
     21. Start-up
   ===================================================================== */

'use strict';

/* =====================================================================
   1. CONSTANTS
   ===================================================================== */

const STORAGE_KEYS = {
    users: 'loanease_users',
    history: 'loanease_history'
};

const SESSION_KEYS = {
    session: 'loanease_session',
    selected: 'loanease_selected_calc'
};

const LIMITS = {
    minAmount: 1000,
    maxAmount: 100000000,   // ₹10 crore
    minRate: 0,
    maxRate: 50,
    maxYears: 30,
    maxMonths: 360
};

const PBKDF2_ITERATIONS = 150000;
const MAX_HISTORY_PER_USER = 50;

const VIEWS = ['landing', 'login', 'register', 'app'];

const VIEW_TITLES = {
    landing: 'LoanEase – Loan EMI Calculator',
    login: 'Login – LoanEase',
    register: 'Register – LoanEase'
};

const MODULES = {
    dashboard: 'Dashboard',
    calculator: 'EMI Calculator',
    analysis: 'EMI Analysis',
    compare: 'Compare Loans',
    history: 'Calculation History',
    schedule: 'Amortization Schedule',
    profile: 'My Profile'
};

const ROUTE_PATTERN = /^#app-([a-z]+)$/;

/* Variables that change while the app is running */
let currentView = 'landing';
let currentModule = null;
let chartInstance = null;
let toastTimer = null;

/* =====================================================================
   2. ELEMENT REFERENCES
   All elements are found once and stored in the "el" object.
   Example: el.loanAmount is document.getElementById('loanAmount')
   ===================================================================== */

const el = {};

const ELEMENT_IDS = [
    // Landing page
    'landingMenuToggle', 'landingNav',
    // Login
    'loginForm', 'loginEmail', 'loginPassword',
    'loginEmailError', 'loginPasswordError', 'loginFormError',
    // Registration
    'registerForm', 'registerName', 'registerEmail', 'registerPhone',
    'registerPassword', 'registerConfirm',
    'registerNameError', 'registerEmailError', 'registerPhoneError',
    'registerPasswordError', 'registerConfirmError', 'registerFormError',
    // Application shell
    'sidebar', 'sidebarOverlay', 'sidebarToggle', 'sidebarLogoutBtn',
    'moduleTitle', 'topbarName', 'topbarAvatar',
    // Dashboard
    'welcomeName', 'statTotalCalcs', 'statTotalAmount', 'statLatestEmi',
    'latestEmpty', 'latestDetails', 'latestDate', 'latestAmount', 'latestRate',
    'latestTenure', 'latestEmi', 'latestInterest', 'latestTotal',
    'recentEmpty', 'recentTableWrapper', 'recentBody',
    // EMI calculator
    'emiForm', 'loanAmount', 'interestRate', 'tenureYears', 'tenureMonths',
    'loanAmountError', 'interestRateError', 'tenureError', 'resetBtn',
    'calcResults', 'resultEmi', 'resultInterest', 'resultTotal', 'resultNote',
    'goAnalysisBtn', 'goScheduleBtn', 'calcPlaceholder',
    // EMI analysis
    'analysisEmpty', 'analysisContent', 'sumAmount', 'sumRate', 'sumTenure',
    'sumEmi', 'sumInterest', 'sumTotal', 'sumShare', 'emiChart',
    // Loan comparison
    'compareForm',
    'amountA', 'rateA', 'yearsA', 'monthsA', 'amountAError', 'rateAError', 'tenureAError',
    'amountB', 'rateB', 'yearsB', 'monthsB', 'amountBError', 'rateBError', 'tenureBError',
    'compareResetBtn', 'compareResults',
    'cmpAmountA', 'cmpAmountB', 'cmpRateA', 'cmpRateB', 'cmpTenureA', 'cmpTenureB',
    'cmpEmiA', 'cmpEmiB', 'cmpInterestA', 'cmpInterestB', 'cmpTotalA', 'cmpTotalB',
    'compareVerdict',
    // History
    'historyCount', 'clearHistoryBtn', 'historyEmpty', 'historyTableWrapper', 'historyBody',
    // Amortization schedule
    'scheduleEmpty', 'scheduleContent', 'scheduleInfo', 'downloadCsvBtn', 'scheduleBody',
    // Profile
    'profileAvatar', 'profileHeading', 'profileName', 'profileEmail', 'profilePhone',
    'profileSince', 'profileCalcCount', 'profileLogoutBtn',
    // Toast message
    'toast'
];

function cacheElements() {
    ELEMENT_IDS.forEach(function (id) {
        el[id] = document.getElementById(id);
        if (!el[id]) {
            console.warn('LoanEase: element with id "' + id + '" was not found in index.html');
        }
    });
}

/* =====================================================================
   3. STORAGE HELPERS
   "type" is either 'local' (LocalStorage) or 'session' (sessionStorage).
   Every call is wrapped in try/catch because browsers can block storage
   (private mode, disabled cookies, full storage and so on).
   ===================================================================== */

function getStorageArea(type) {
    return type === 'session' ? window.sessionStorage : window.localStorage;
}

function readStorage(type, key, fallback) {
    try {
        const raw = getStorageArea(type).getItem(key);
        if (raw === null) {
            return fallback;
        }
        const parsed = JSON.parse(raw);
        return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) {
        return fallback;
    }
}

function writeStorage(type, key, value) {
    try {
        getStorageArea(type).setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        return false;
    }
}

function removeStorage(type, key) {
    try {
        getStorageArea(type).removeItem(key);
    } catch (error) {
        /* nothing to do */
    }
}

/* =====================================================================
   4. USERS AND SESSION
   ===================================================================== */

function isValidUserRecord(user) {
    return Boolean(user) &&
        typeof user === 'object' &&
        typeof user.fullName === 'string' &&
        typeof user.email === 'string' &&
        typeof user.phone === 'string' &&
        typeof user.passwordHash === 'string' &&
        typeof user.salt === 'string' &&
        typeof user.iterations === 'number' &&
        typeof user.createdAt === 'string';
}

function getUsers() {
    const users = readStorage('local', STORAGE_KEYS.users, []);
    return Array.isArray(users) ? users.filter(isValidUserRecord) : [];
}

function saveUsers(users) {
    return writeStorage('local', STORAGE_KEYS.users, users);
}

function createSession(email) {
    return writeStorage('session', SESSION_KEYS.session, {
        email: email,
        loggedInAt: new Date().toISOString()
    });
}

function endSession() {
    removeStorage('session', SESSION_KEYS.session);
    removeStorage('session', SESSION_KEYS.selected);
}

/* Returns the logged-in user object, or null if nobody is logged in. */
function getCurrentUser() {
    const session = readStorage('session', SESSION_KEYS.session, null);
    if (!session || typeof session.email !== 'string') {
        return null;
    }
    const user = getUsers().find(function (item) {
        return item.email === session.email;
    });
    if (!user) {
        endSession();
        return null;
    }
    return user;
}

/* =====================================================================
   5. PASSWORD HASHING (Web Crypto API)
   - The password is never saved. Only a salted hash is saved.
   - PBKDF2 with SHA-256 repeats the hashing many times, which makes
     guessing passwords slower.
   - LIMITATION: this all runs in the browser. Anyone who can open the
     browser's developer tools can read the stored salt and hash, so this
     is NOT a replacement for real server-side authentication.
   ===================================================================== */

function isHashingAvailable() {
    return Boolean(window.crypto && window.crypto.subtle && window.crypto.getRandomValues && window.TextEncoder);
}

function bufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer)).map(function (byte) {
        return byte.toString(16).padStart(2, '0');
    }).join('');
}

function hexToBytes(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return bytes;
}

function generateSalt() {
    const salt = new Uint8Array(16);
    window.crypto.getRandomValues(salt);
    return bufferToHex(salt.buffer);
}

async function hashPassword(password, saltHex, iterations) {
    const encoder = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: iterations, hash: 'SHA-256' },
        keyMaterial,
        256
    );
    return bufferToHex(bits);
}

/* Compares two strings in a way that takes the same time for any input. */
function safeEqual(a, b) {
    if (a.length !== b.length) {
        return false;
    }
    let difference = 0;
    for (let i = 0; i < a.length; i++) {
        difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return difference === 0;
}

const HASHING_UNAVAILABLE_MESSAGE =
    'Secure password hashing is not available here. Please open LoanEase over HTTPS ' +
    '(for example on Render) or on http://localhost, using an up-to-date browser.';

/* =====================================================================
   6. FORMATTING HELPERS (Indian Rupee)
   ===================================================================== */

const currencyTwoDecimals = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

const currencyNoDecimals = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
});

/* Always 2 decimals, e.g. ₹20,517.55 */
function formatCurrency(value) {
    return currencyTwoDecimals.format(value);
}

/* No decimals for whole amounts, e.g. ₹10,00,000 */
function formatAmount(value) {
    return Number.isInteger(value) ? currencyNoDecimals.format(value) : currencyTwoDecimals.format(value);
}

function formatRate(rate) {
    return parseFloat(Number(rate).toFixed(2)) + '%';
}

function formatTenure(totalMonths) {
    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    const parts = [];
    if (years > 0) {
        parts.push(years + (years === 1 ? ' year' : ' years'));
    }
    if (months > 0) {
        parts.push(months + (months === 1 ? ' month' : ' months'));
    }
    return parts.join(' ');
}

function formatDateTime(isoString) {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) {
        return '—';
    }
    return date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatLongDate(isoString) {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) {
        return '—';
    }
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatPhone(digits) {
    if (/^\d{10}$/.test(digits)) {
        return '+91 ' + digits.slice(0, 5) + ' ' + digits.slice(5);
    }
    return digits;
}

function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFirstName(fullName) {
    return fullName.trim().split(/\s+/)[0] || fullName;
}

function getInitial(fullName) {
    return fullName.trim().charAt(0).toUpperCase() || 'U';
}

function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        try {
            return window.crypto.randomUUID();
        } catch (error) {
            /* fall through to the simple id below */
        }
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/* =====================================================================
   7. VALIDATION HELPERS
   ===================================================================== */

function setFieldError(inputs, errorElement, message) {
    const list = Array.isArray(inputs) ? inputs : [inputs];
    list.forEach(function (input) {
        input.classList.add('input-error');
        input.setAttribute('aria-invalid', 'true');
    });
    if (errorElement) {
        errorElement.textContent = message;
    }
}

function clearFieldError(inputs, errorElement) {
    const list = Array.isArray(inputs) ? inputs : [inputs];
    list.forEach(function (input) {
        input.classList.remove('input-error');
        input.removeAttribute('aria-invalid');
    });
    if (errorElement) {
        errorElement.textContent = '';
    }
}

function clearFormErrors(form) {
    form.querySelectorAll('.error-message').forEach(function (message) {
        message.textContent = '';
    });
    form.querySelectorAll('input').forEach(function (input) {
        input.classList.remove('input-error');
        input.removeAttribute('aria-invalid');
    });
}

/* Removes the error message while the user types in a field. */
function bindLiveClear(inputIds, errorId, formErrorId) {
    const inputs = inputIds.map(function (id) { return el[id]; });
    inputs.forEach(function (input) {
        input.setAttribute('aria-describedby', errorId);
        input.addEventListener('input', function () {
            clearFieldError(inputs, el[errorId]);
            if (formErrorId) {
                el[formErrorId].textContent = '';
            }
        });
    });
}

function hasMoreThanTwoDecimals(value) {
    return Math.abs(value * 100 - Math.round(value * 100)) > 1e-6;
}

/* ----- Loan field validators (each returns { error, value }) ----- */

function validateAmount(input) {
    const text = input.value.trim();
    if (text === '') {
        if (input.validity && input.validity.badInput) {
            return { error: 'Please enter a valid number for the loan amount.' };
        }
        return { error: 'Please enter the loan amount.' };
    }
    const value = Number(text);
    if (!Number.isFinite(value)) {
        return { error: 'Please enter a valid number for the loan amount.' };
    }
    if (value < LIMITS.minAmount) {
        return { error: 'Loan amount must be at least ' + formatAmount(LIMITS.minAmount) + '.' };
    }
    if (value > LIMITS.maxAmount) {
        return { error: 'Loan amount cannot be more than ' + formatAmount(LIMITS.maxAmount) + '.' };
    }
    if (hasMoreThanTwoDecimals(value)) {
        return { error: 'Loan amount can have at most 2 decimal places.' };
    }
    return { error: '', value: value };
}

function validateRate(input) {
    const text = input.value.trim();
    if (text === '') {
        if (input.validity && input.validity.badInput) {
            return { error: 'Please enter a valid number for the interest rate.' };
        }
        return { error: 'Please enter the annual interest rate (enter 0 for no interest).' };
    }
    const value = Number(text);
    if (!Number.isFinite(value)) {
        return { error: 'Please enter a valid number for the interest rate.' };
    }
    if (value < LIMITS.minRate) {
        return { error: 'Interest rate cannot be negative.' };
    }
    if (value > LIMITS.maxRate) {
        return { error: 'Interest rate cannot be more than ' + LIMITS.maxRate + '%.' };
    }
    if (hasMoreThanTwoDecimals(value)) {
        return { error: 'Interest rate can have at most 2 decimal places.' };
    }
    return { error: '', value: value };
}

function validateTenure(yearsInput, monthsInput) {
    const yearsText = yearsInput.value.trim();
    const monthsText = monthsInput.value.trim();

    if (yearsText === '' && monthsText === '') {
        return { error: 'Please enter the loan tenure in years and/or months.' };
    }

    const years = yearsText === '' ? 0 : Number(yearsText);
    const months = monthsText === '' ? 0 : Number(monthsText);

    if (!Number.isInteger(years) || !Number.isInteger(months) || years < 0 || months < 0) {
        return { error: 'Years and months must be whole numbers (0 or more).' };
    }
    if (years > LIMITS.maxYears) {
        return { error: 'Tenure cannot be more than ' + LIMITS.maxYears + ' years.' };
    }
    if (months > 11) {
        return { error: 'Months must be between 0 and 11. Use the Years field for longer periods.' };
    }

    const totalMonths = years * 12 + months;
    if (totalMonths < 1) {
        return { error: 'Loan tenure must be at least 1 month.' };
    }
    if (totalMonths > LIMITS.maxMonths) {
        return { error: 'Loan tenure cannot be more than ' + LIMITS.maxYears + ' years (' + LIMITS.maxMonths + ' months).' };
    }
    return { error: '', value: totalMonths };
}

/*
   Reads and validates one set of loan fields.
   "fields" contains the input elements and their error elements.
   Returns { valid, amount, rate, totalMonths }.
*/
function readLoanInputs(fields) {
    const amountResult = validateAmount(fields.amount);
    const rateResult = validateRate(fields.rate);
    const tenureResult = validateTenure(fields.years, fields.months);

    clearFieldError(fields.amount, fields.amountError);
    clearFieldError(fields.rate, fields.rateError);
    clearFieldError([fields.years, fields.months], fields.tenureError);

    if (amountResult.error) {
        setFieldError(fields.amount, fields.amountError, amountResult.error);
    }
    if (rateResult.error) {
        setFieldError(fields.rate, fields.rateError, rateResult.error);
    }
    if (tenureResult.error) {
        setFieldError([fields.years, fields.months], fields.tenureError, tenureResult.error);
    }

    const valid = !amountResult.error && !rateResult.error && !tenureResult.error;
    return {
        valid: valid,
        amount: amountResult.value,
        rate: rateResult.value,
        totalMonths: tenureResult.value
    };
}

function getCalculatorFields() {
    return {
        amount: el.loanAmount, rate: el.interestRate, years: el.tenureYears, months: el.tenureMonths,
        amountError: el.loanAmountError, rateError: el.interestRateError, tenureError: el.tenureError
    };
}

function getCompareFields(letter) {
    return {
        amount: el['amount' + letter], rate: el['rate' + letter],
        years: el['years' + letter], months: el['months' + letter],
        amountError: el['amount' + letter + 'Error'],
        rateError: el['rate' + letter + 'Error'],
        tenureError: el['tenure' + letter + 'Error']
    };
}

/* ----- Account field validators (each returns an error message or '') ----- */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateEmailText(email) {
    if (email === '') {
        return 'Please enter your email address.';
    }
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return 'Please enter a valid email address (for example, name@example.com).';
    }
    return '';
}

function validateFullName(name) {
    if (name === '') {
        return 'Please enter your full name.';
    }
    if (name.length < 2) {
        return 'Your name must have at least 2 characters.';
    }
    if (name.length > 60) {
        return 'Your name can have at most 60 characters.';
    }
    if (!/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(name)) {
        return 'Your name can contain only letters, spaces, dots, hyphens and apostrophes.';
    }
    return '';
}

/* Removes spaces and the +91 / 91 / 0 prefix so that only the 10 digits remain. */
function normalizePhone(raw) {
    let digits = raw.replace(/[\s\-()]/g, '');
    if (digits.indexOf('+91') === 0) {
        digits = digits.slice(3);
    } else if (digits.length === 12 && digits.indexOf('91') === 0) {
        digits = digits.slice(2);
    } else if (digits.length === 11 && digits.charAt(0) === '0') {
        digits = digits.slice(1);
    }
    return digits;
}

function validatePhoneDigits(digits, rawText) {
    if (rawText.trim() === '') {
        return 'Please enter your phone number.';
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
        return 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9.';
    }
    return '';
}

function validateNewPassword(password) {
    if (password === '') {
        return 'Please create a password.';
    }
    if (password.length < 8) {
        return 'Your password must have at least 8 characters.';
    }
    if (password.length > 64) {
        return 'Your password can have at most 64 characters.';
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return 'Your password must contain both letters and numbers.';
    }
    return '';
}

/* =====================================================================
   8. LOAN MATHEMATICS
   Reducing-balance EMI formula:
       EMI = P × r × (1 + r)^n ÷ [(1 + r)^n − 1]
   P = principal, r = monthly rate (annual rate ÷ 12 ÷ 100), n = months.
   When the interest rate is 0, the formula would divide by zero, so the
   EMI is simply P ÷ n.
   ===================================================================== */

function computeLoan(principal, annualRate, months) {
    const monthlyRate = annualRate / 12 / 100;
    let emi;

    if (annualRate === 0) {
        emi = principal / months;
    } else {
        const growth = Math.pow(1 + monthlyRate, months);
        emi = (principal * monthlyRate * growth) / (growth - 1);
    }
    emi = round2(emi);

    const schedule = [];
    let balance = round2(principal);
    let totalInterest = 0;
    let totalPayment = 0;

    for (let month = 1; month <= months; month++) {
        const opening = balance;
        const interest = annualRate === 0 ? 0 : round2(opening * monthlyRate);
        let principalPart;
        let payment;

        if (month === months) {
            /* The last instalment clears the remaining balance exactly. */
            principalPart = opening;
            payment = round2(principalPart + interest);
        } else {
            payment = emi;
            principalPart = round2(payment - interest);
            if (principalPart > opening) {
                principalPart = opening;
                payment = round2(principalPart + interest);
            }
        }

        const closing = round2(opening - principalPart);

        schedule.push({
            month: month,
            opening: opening,
            payment: payment,
            principal: principalPart,
            interest: interest,
            closing: closing
        });

        balance = closing;
        totalInterest += interest;
        totalPayment += payment;
    }

    return {
        emi: emi,
        totalInterest: round2(totalInterest),
        totalPayment: round2(totalPayment),
        schedule: schedule
    };
}

/* =====================================================================
   9. CALCULATION HISTORY STORAGE
   Every record belongs to one user (userEmail), so each logged-in user
   only sees and changes their own records.
   ===================================================================== */

function isValidHistoryRecord(record) {
    if (!record || typeof record !== 'object') {
        return false;
    }
    if (typeof record.id !== 'string' || typeof record.userEmail !== 'string' || typeof record.createdAt !== 'string') {
        return false;
    }
    const numbers = [record.amount, record.rate, record.totalMonths, record.emi, record.totalInterest, record.totalPayment];
    const allNumbers = numbers.every(function (n) {
        return typeof n === 'number' && Number.isFinite(n);
    });
    return allNumbers && record.amount > 0 && record.rate >= 0 &&
        record.totalMonths >= 1 && record.totalMonths <= LIMITS.maxMonths;
}

function getAllHistory() {
    const records = readStorage('local', STORAGE_KEYS.history, []);
    return Array.isArray(records) ? records.filter(isValidHistoryRecord) : [];
}

/* Newest record first */
function getUserHistory(email) {
    return getAllHistory()
        .filter(function (record) { return record.userEmail === email; })
        .sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
}

function addHistoryRecord(record) {
    let all = getAllHistory();
    all.push(record);

    /* Keep only the newest MAX_HISTORY_PER_USER records for this user. */
    const mine = all
        .filter(function (item) { return item.userEmail === record.userEmail; })
        .sort(function (a, b) { return new Date(a.createdAt) - new Date(b.createdAt); });

    if (mine.length > MAX_HISTORY_PER_USER) {
        const idsToRemove = new Set(mine.slice(0, mine.length - MAX_HISTORY_PER_USER).map(function (item) { return item.id; }));
        all = all.filter(function (item) { return !idsToRemove.has(item.id); });
    }
    return writeStorage('local', STORAGE_KEYS.history, all);
}

function deleteHistoryRecord(id, email) {
    const remaining = getAllHistory().filter(function (record) {
        return !(record.id === id && record.userEmail === email);
    });
    return writeStorage('local', STORAGE_KEYS.history, remaining);
}

function clearUserHistory(email) {
    const remaining = getAllHistory().filter(function (record) {
        return record.userEmail !== email;
    });
    return writeStorage('local', STORAGE_KEYS.history, remaining);
}

/* The "selected" calculation is the one shown in Analysis and Schedule.
   If none is selected (or it was deleted), the latest one is used. */
function setSelectedCalcId(id) {
    writeStorage('session', SESSION_KEYS.selected, id);
}

function getSelectedCalculation(user) {
    const history = getUserHistory(user.email);
    const selectedId = readStorage('session', SESSION_KEYS.selected, null);
    const found = history.find(function (record) { return record.id === selectedId; });
    return found || history[0] || null;
}

/* =====================================================================
   10. UI HELPERS (toast, views, menus, sidebar)
   ===================================================================== */

function showToast(message, type) {
    el.toast.textContent = message;
    el.toast.className = 'toast show' + (type === 'success' || type === 'error' ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
        el.toast.classList.remove('show');
    }, 3600);
}

function setText(element, text) {
    element.textContent = text;
}

function createCell(text) {
    const cell = document.createElement('td');
    cell.textContent = text;
    return cell;
}

/* ----- Landing page menu (mobile) ----- */

function openLandingMenu() {
    el.landingNav.classList.add('open');
    el.landingMenuToggle.classList.add('open');
    el.landingMenuToggle.setAttribute('aria-expanded', 'true');
    el.landingMenuToggle.setAttribute('aria-label', 'Close navigation menu');
}

function closeLandingMenu() {
    el.landingNav.classList.remove('open');
    el.landingMenuToggle.classList.remove('open');
    el.landingMenuToggle.setAttribute('aria-expanded', 'false');
    el.landingMenuToggle.setAttribute('aria-label', 'Open navigation menu');
}

function toggleLandingMenu() {
    if (el.landingNav.classList.contains('open')) {
        closeLandingMenu();
    } else {
        openLandingMenu();
    }
}

/* ----- Dashboard sidebar (mobile) ----- */

function openSidebar() {
    el.sidebar.classList.add('open');
    el.sidebarOverlay.classList.remove('hidden');
    el.sidebarToggle.setAttribute('aria-expanded', 'true');
    el.sidebarToggle.setAttribute('aria-label', 'Close sidebar menu');
    document.body.classList.add('no-scroll');
}

function closeSidebar() {
    el.sidebar.classList.remove('open');
    el.sidebarOverlay.classList.add('hidden');
    el.sidebarToggle.setAttribute('aria-expanded', 'false');
    el.sidebarToggle.setAttribute('aria-label', 'Open sidebar menu');
    document.body.classList.remove('no-scroll');
}

function toggleSidebar() {
    if (el.sidebar.classList.contains('open')) {
        closeSidebar();
    } else {
        openSidebar();
    }
}

/* ----- Views: landing, login, register, app ----- */

function showView(name) {
    VIEWS.forEach(function (view) {
        document.getElementById(view + 'View').classList.toggle('hidden', view !== name);
    });
    currentView = name;

    closeLandingMenu();
    if (name !== 'app') {
        closeSidebar();
        document.title = VIEW_TITLES[name];
        window.scrollTo(0, 0);
    }
    if (name === 'login') {
        clearFormErrors(el.loginForm);
    }
    if (name === 'register') {
        clearFormErrors(el.registerForm);
    }
}

function handleViewTarget(target) {
    if (VIEWS.indexOf(target) === -1) {
        return;
    }
    /* A logged-in user does not need the login or registration pages. */
    if (target !== 'app' && getCurrentUser()) {
        navigateToModule('dashboard');
        return;
    }
    showView(target);
}

/* =====================================================================
   11. NAVIGATION AND ROUTE PROTECTION
   Dashboard modules use the URL hash (for example #app-history).
   Every navigation checks that a user is logged in first.
   ===================================================================== */

function redirectToLogin() {
    showView('login');
    showToast('Please login to access the dashboard.', 'error');
}

/* Returns the logged-in user, or sends the visitor to the login page. */
function requireAuth() {
    const user = getCurrentUser();
    if (!user) {
        redirectToLogin();
        return null;
    }
    return user;
}

function updateUserChrome(user) {
    setText(el.topbarName, user.fullName);
    setText(el.topbarAvatar, getInitial(user.fullName));
}

function navigateToModule(name) {
    if (!MODULES[name]) {
        name = 'dashboard';
    }
    const user = requireAuth();
    if (!user) {
        return;
    }

    showView('app');
    showModule(name, user);

    const targetHash = '#app-' + name;
    if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
    }
}

function showModule(name, user) {
    document.querySelectorAll('.module').forEach(function (section) {
        section.classList.toggle('active', section.id === 'module-' + name);
    });

    document.querySelectorAll('.sidebar-link').forEach(function (link) {
        const isActive = link.dataset.module === name;
        link.classList.toggle('active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });

    currentModule = name;
    setText(el.moduleTitle, MODULES[name]);
    document.title = MODULES[name] + ' – LoanEase';
    updateUserChrome(user);

    switch (name) {
        case 'dashboard':
            renderDashboard(user);
            break;
        case 'analysis':
            renderAnalysis(user);
            break;
        case 'history':
            renderHistory(user);
            break;
        case 'schedule':
            renderSchedule(user);
            break;
        case 'profile':
            renderProfile(user);
            break;
        default:
            break;
    }

    closeSidebar();
    window.scrollTo(0, 0);
}

/* Runs when the URL hash changes (back button, typed address, etc.). */
function handleHashChange() {
    const match = ROUTE_PATTERN.exec(window.location.hash);
    if (!match || !MODULES[match[1]]) {
        return;   /* not a dashboard route (for example #features on the home page) */
    }

    const name = match[1];
    const user = getCurrentUser();

    if (!user) {
        window.location.hash = '';
        redirectToLogin();
        return;
    }
    if (currentView === 'app' && currentModule === name) {
        return;
    }
    navigateToModule(name);
}

/* =====================================================================
   12. REGISTRATION, LOGIN AND LOGOUT
   ===================================================================== */

async function handleRegister(event) {
    event.preventDefault();
    clearFormErrors(el.registerForm);

    const fullName = el.registerName.value.trim().replace(/\s+/g, ' ');
    const email = el.registerEmail.value.trim().toLowerCase();
    const phoneRaw = el.registerPhone.value;
    const phone = normalizePhone(phoneRaw);
    const password = el.registerPassword.value;
    const confirm = el.registerConfirm.value;

    let valid = true;

    const nameError = validateFullName(fullName);
    if (nameError) {
        setFieldError(el.registerName, el.registerNameError, nameError);
        valid = false;
    }

    const emailError = validateEmailText(email);
    if (emailError) {
        setFieldError(el.registerEmail, el.registerEmailError, emailError);
        valid = false;
    }

    const phoneError = validatePhoneDigits(phone, phoneRaw);
    if (phoneError) {
        setFieldError(el.registerPhone, el.registerPhoneError, phoneError);
        valid = false;
    }

    const passwordError = validateNewPassword(password);
    if (passwordError) {
        setFieldError(el.registerPassword, el.registerPasswordError, passwordError);
        valid = false;
    }

    if (confirm === '') {
        setFieldError(el.registerConfirm, el.registerConfirmError, 'Please confirm your password.');
        valid = false;
    } else if (!passwordError && password !== confirm) {
        setFieldError(el.registerConfirm, el.registerConfirmError, 'The passwords do not match.');
        valid = false;
    }

    if (!valid) {
        return;
    }

    /* Prevent duplicate registration with the same email address. */
    const users = getUsers();
    const alreadyExists = users.some(function (user) { return user.email === email; });
    if (alreadyExists) {
        setFieldError(el.registerEmail, el.registerEmailError, 'This email is already registered. Please login instead.');
        return;
    }

    if (!isHashingAvailable()) {
        el.registerFormError.textContent = HASHING_UNAVAILABLE_MESSAGE;
        return;
    }

    const submitButton = el.registerForm.querySelector('button[type="submit"]');
    const originalLabel = submitButton.textContent;
    submitButton.textContent = 'Please wait…';
    submitButton.disabled = true;

    try {
        const salt = generateSalt();
        const passwordHash = await hashPassword(password, salt, PBKDF2_ITERATIONS);

        users.push({
            id: generateId(),
            fullName: fullName,
            email: email,
            phone: phone,
            passwordHash: passwordHash,
            salt: salt,
            iterations: PBKDF2_ITERATIONS,
            createdAt: new Date().toISOString()
        });

        if (!saveUsers(users)) {
            el.registerFormError.textContent =
                'Your account could not be saved. Your browser may be blocking LocalStorage or its storage is full.';
            return;
        }

        el.registerForm.reset();
        showView('login');
        el.loginEmail.value = email;
        showToast('Registration successful! Please login.', 'success');
    } catch (error) {
        el.registerFormError.textContent = 'Something went wrong while creating your account. Please try again.';
    } finally {
        submitButton.textContent = originalLabel;
        submitButton.disabled = false;
    }
}

async function handleLogin(event) {
    event.preventDefault();
    clearFormErrors(el.loginForm);

    const email = el.loginEmail.value.trim().toLowerCase();
    const password = el.loginPassword.value;

    let valid = true;

    const emailError = validateEmailText(email);
    if (emailError) {
        setFieldError(el.loginEmail, el.loginEmailError, emailError);
        valid = false;
    }
    if (password === '') {
        setFieldError(el.loginPassword, el.loginPasswordError, 'Please enter your password.');
        valid = false;
    }
    if (!valid) {
        return;
    }

    const user = getUsers().find(function (item) { return item.email === email; });
    if (!user) {
        setFieldError(el.loginEmail, el.loginEmailError, 'No account was found with this email. Please register first.');
        return;
    }

    if (!isHashingAvailable()) {
        el.loginFormError.textContent = HASHING_UNAVAILABLE_MESSAGE;
        return;
    }

    const submitButton = el.loginForm.querySelector('button[type="submit"]');
    const originalLabel = submitButton.textContent;
    submitButton.textContent = 'Please wait…';
    submitButton.disabled = true;

    try {
        const enteredHash = await hashPassword(password, user.salt, user.iterations);

        if (!safeEqual(enteredHash, user.passwordHash)) {
            setFieldError(el.loginPassword, el.loginPasswordError, 'Incorrect password. Please try again.');
            return;
        }

        if (!createSession(user.email)) {
            el.loginFormError.textContent =
                'Your login session could not be started. Your browser may be blocking session storage.';
            return;
        }

        el.loginForm.reset();
        navigateToModule('dashboard');
        showToast('Welcome back, ' + getFirstName(user.fullName) + '!', 'success');
    } catch (error) {
        el.loginFormError.textContent = 'Something went wrong while logging in. Please try again.';
    } finally {
        submitButton.textContent = originalLabel;
        submitButton.disabled = false;
    }
}

function handleLogout() {
    endSession();
    destroyChart();
    resetCalculatorForm();
    resetCompareForm();

    /* Return the dashboard to its starting state for the next login. */
    document.querySelectorAll('.module').forEach(function (section) {
        section.classList.toggle('active', section.id === 'module-dashboard');
    });
    document.querySelectorAll('.sidebar-link').forEach(function (link) {
        link.classList.toggle('active', link.dataset.module === 'dashboard');
        link.removeAttribute('aria-current');
    });
    currentModule = null;

    closeSidebar();
    window.location.hash = '';
    showView('landing');
    showToast('You have been logged out.', 'success');
}

/* =====================================================================
   13. EMI CALCULATOR MODULE
   ===================================================================== */

function handleCalculate(event) {
    event.preventDefault();

    const user = requireAuth();
    if (!user) {
        return;
    }

    const inputs = readLoanInputs(getCalculatorFields());
    if (!inputs.valid) {
        el.calcResults.classList.add('hidden');
        el.calcPlaceholder.classList.remove('hidden');
        return;
    }

    const loan = computeLoan(inputs.amount, inputs.rate, inputs.totalMonths);

    /* Show the results */
    setText(el.resultEmi, formatCurrency(loan.emi));
    setText(el.resultInterest, formatCurrency(loan.totalInterest));
    setText(el.resultTotal, formatCurrency(loan.totalPayment));

    if (inputs.rate === 0) {
        setText(el.resultNote,
            'This is an interest-free loan, so you repay only the principal over ' +
            inputs.totalMonths + ' monthly instalments.');
    } else {
        setText(el.resultNote,
            'Based on ' + formatAmount(inputs.amount) + ' at ' + formatRate(inputs.rate) +
            ' per year for ' + formatTenure(inputs.totalMonths) +
            ' (' + inputs.totalMonths + ' monthly instalments).');
    }

    el.calcResults.classList.remove('hidden');
    el.calcPlaceholder.classList.add('hidden');

    /* Save the calculation to the user's history */
    const record = {
        id: generateId(),
        userEmail: user.email,
        createdAt: new Date().toISOString(),
        amount: inputs.amount,
        rate: inputs.rate,
        totalMonths: inputs.totalMonths,
        emi: loan.emi,
        totalInterest: loan.totalInterest,
        totalPayment: loan.totalPayment
    };

    if (addHistoryRecord(record)) {
        setSelectedCalcId(record.id);
        showToast('EMI calculated and saved to your history.', 'success');
    } else {
        showToast('EMI calculated, but it could not be saved to history (browser storage is unavailable).', 'error');
    }
}

function resetCalculatorForm() {
    el.emiForm.reset();
    clearFormErrors(el.emiForm);
    el.calcResults.classList.add('hidden');
    el.calcPlaceholder.classList.remove('hidden');
    setText(el.resultNote, '');
}

/* =====================================================================
   14. EMI ANALYSIS MODULE (Chart.js doughnut chart)
   ===================================================================== */

function destroyChart() {
    if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
    }
}

function drawChart(calc) {
    destroyChart();

    const chartBox = el.emiChart.parentElement;
    let chartMessage = chartBox.querySelector('.chart-error');

    /* If the Chart.js CDN could not be loaded, show a clear message. */
    if (typeof Chart === 'undefined') {
        el.emiChart.classList.add('hidden');
        if (!chartMessage) {
            chartMessage = document.createElement('p');
            chartMessage.className = 'placeholder-text chart-error';
            chartMessage.textContent =
                'The chart could not be loaded. Please check your internet connection and refresh the page.';
            chartBox.appendChild(chartMessage);
        }
        return;
    }

    if (chartMessage) {
        chartMessage.remove();
    }
    el.emiChart.classList.remove('hidden');

    try {
        chartInstance = new Chart(el.emiChart.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Principal', 'Interest'],
                datasets: [{
                    data: [calc.amount, calc.totalInterest],
                    backgroundColor: ['#0b2545', '#13a89e'],
                    borderColor: '#ffffff',
                    borderWidth: 3,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { padding: 18, usePointStyle: true, font: { size: 14 } }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const total = context.dataset.data.reduce(function (sum, value) { return sum + value; }, 0);
                                const percent = total > 0 ? (context.parsed / total * 100).toFixed(1) : '0.0';
                                return ' ' + context.label + ': ' + formatCurrency(context.parsed) + ' (' + percent + '%)';
                            }
                        }
                    }
                }
            }
        });
    } catch (error) {
        showToast('The chart could not be drawn.', 'error');
    }
}

function renderAnalysis(user) {
    const calc = getSelectedCalculation(user);

    if (!calc) {
        el.analysisEmpty.classList.remove('hidden');
        el.analysisContent.classList.add('hidden');
        destroyChart();
        return;
    }

    el.analysisEmpty.classList.add('hidden');
    el.analysisContent.classList.remove('hidden');

    setText(el.sumAmount, formatAmount(calc.amount));
    setText(el.sumRate, formatRate(calc.rate));
    setText(el.sumTenure, formatTenure(calc.totalMonths) + ' (' + calc.totalMonths + ' months)');
    setText(el.sumEmi, formatCurrency(calc.emi));
    setText(el.sumInterest, formatCurrency(calc.totalInterest));
    setText(el.sumTotal, formatCurrency(calc.totalPayment));

    const share = calc.totalPayment > 0 ? (calc.totalInterest / calc.totalPayment * 100) : 0;
    setText(el.sumShare, share.toFixed(1) + '%');

    drawChart(calc);
}

/* =====================================================================
   15. LOAN COMPARISON MODULE
   ===================================================================== */

function handleCompare(event) {
    event.preventDefault();

    if (!requireAuth()) {
        return;
    }

    /* Both loans are validated so that every error is shown together. */
    const loanA = readLoanInputs(getCompareFields('A'));
    const loanB = readLoanInputs(getCompareFields('B'));

    if (!loanA.valid || !loanB.valid) {
        el.compareResults.classList.add('hidden');
        return;
    }

    const resultA = computeLoan(loanA.amount, loanA.rate, loanA.totalMonths);
    const resultB = computeLoan(loanB.amount, loanB.rate, loanB.totalMonths);

    setText(el.cmpAmountA, formatAmount(loanA.amount));
    setText(el.cmpAmountB, formatAmount(loanB.amount));
    setText(el.cmpRateA, formatRate(loanA.rate));
    setText(el.cmpRateB, formatRate(loanB.rate));
    setText(el.cmpTenureA, formatTenure(loanA.totalMonths));
    setText(el.cmpTenureB, formatTenure(loanB.totalMonths));
    setText(el.cmpEmiA, formatCurrency(resultA.emi));
    setText(el.cmpEmiB, formatCurrency(resultB.emi));
    setText(el.cmpInterestA, formatCurrency(resultA.totalInterest));
    setText(el.cmpInterestB, formatCurrency(resultB.totalInterest));
    setText(el.cmpTotalA, formatCurrency(resultA.totalPayment));
    setText(el.cmpTotalB, formatCurrency(resultB.totalPayment));

    /* Highlight the lower total repayment */
    el.cmpTotalA.classList.remove('better');
    el.cmpTotalB.classList.remove('better');

    const difference = round2(resultA.totalPayment - resultB.totalPayment);
    let verdict;

    if (difference === 0) {
        verdict = 'Both loans have the same total repayment of ' + formatCurrency(resultA.totalPayment) + '.';
    } else {
        const lowerIsA = difference < 0;
        const lowerLetter = lowerIsA ? 'A' : 'B';
        const otherLetter = lowerIsA ? 'B' : 'A';
        const lowerLoan = lowerIsA ? resultA : resultB;
        const otherLoan = lowerIsA ? resultB : resultA;
        const saving = Math.abs(difference);

        (lowerIsA ? el.cmpTotalA : el.cmpTotalB).classList.add('better');

        verdict = 'Loan ' + lowerLetter + ' has the lower total repayment. It costs ' +
            formatCurrency(saving) + ' less in total than Loan ' + otherLetter + '.';

        const emiDifference = round2(Math.abs(lowerLoan.emi - otherLoan.emi));
        if (lowerLoan.emi > otherLoan.emi) {
            verdict += ' However, its monthly EMI is ' + formatCurrency(emiDifference) +
                ' higher, so please check that the monthly payment fits your budget.';
        } else if (lowerLoan.emi < otherLoan.emi) {
            verdict += ' It also has a lower monthly EMI (by ' + formatCurrency(emiDifference) + ').';
        }
    }

    if (loanA.totalMonths !== loanB.totalMonths) {
        verdict += ' Note: the two loans have different tenures, so compare the monthly EMI as well as the total.';
    }

    setText(el.compareVerdict, verdict);
    el.compareResults.classList.remove('hidden');
}

function resetCompareForm() {
    el.compareForm.reset();
    clearFormErrors(el.compareForm);
    el.compareResults.classList.add('hidden');
    el.cmpTotalA.classList.remove('better');
    el.cmpTotalB.classList.remove('better');
    setText(el.compareVerdict, '');
}

/* =====================================================================
   16. HISTORY MODULE
   ===================================================================== */

function createActionButton(label, action, id, styleClass, description) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-small ' + styleClass;
    button.textContent = label;
    button.dataset.action = action;
    button.dataset.id = id;
    button.setAttribute('aria-label', description);
    return button;
}

function renderHistory(user) {
    const history = getUserHistory(user.email);
    const hasRecords = history.length > 0;

    setText(el.historyCount, String(history.length));
    el.historyEmpty.classList.toggle('hidden', hasRecords);
    el.historyTableWrapper.classList.toggle('hidden', !hasRecords);
    el.clearHistoryBtn.classList.toggle('hidden', !hasRecords);
    el.historyBody.textContent = '';

    const fragment = document.createDocumentFragment();

    history.forEach(function (record) {
        const row = document.createElement('tr');
        const dateText = formatDateTime(record.createdAt);

        const actionCell = document.createElement('td');
        const actionWrap = document.createElement('div');
        actionWrap.className = 'table-actions';
        actionWrap.append(
            createActionButton('Analysis', 'analysis', record.id, 'btn-secondary',
                'View analysis of the calculation from ' + dateText),
            createActionButton('Schedule', 'schedule', record.id, 'btn-accent',
                'View schedule of the calculation from ' + dateText),
            createActionButton('Delete', 'delete', record.id, 'btn-danger',
                'Delete the calculation from ' + dateText)
        );
        actionCell.appendChild(actionWrap);

        row.append(
            createCell(dateText),
            createCell(formatAmount(record.amount)),
            createCell(formatRate(record.rate)),
            createCell(formatTenure(record.totalMonths)),
            createCell(formatCurrency(record.emi)),
            createCell(formatCurrency(record.totalInterest)),
            createCell(formatCurrency(record.totalPayment)),
            actionCell
        );
        fragment.appendChild(row);
    });

    el.historyBody.appendChild(fragment);
}

function handleHistoryAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) {
        return;
    }

    const user = requireAuth();
    if (!user) {
        return;
    }

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === 'delete') {
        if (!window.confirm('Delete this calculation from your history?')) {
            return;
        }
        if (deleteHistoryRecord(id, user.email)) {
            if (readStorage('session', SESSION_KEYS.selected, null) === id) {
                removeStorage('session', SESSION_KEYS.selected);
            }
            renderHistory(user);
            showToast('Calculation deleted.', 'success');
        } else {
            showToast('The calculation could not be deleted.', 'error');
        }
    } else if (action === 'analysis') {
        setSelectedCalcId(id);
        navigateToModule('analysis');
    } else if (action === 'schedule') {
        setSelectedCalcId(id);
        navigateToModule('schedule');
    }
}

function handleClearHistory() {
    const user = requireAuth();
    if (!user) {
        return;
    }
    if (getUserHistory(user.email).length === 0) {
        showToast('There is no history to clear.');
        return;
    }
    if (!window.confirm('Delete ALL calculations from your history? This cannot be undone.')) {
        return;
    }
    if (clearUserHistory(user.email)) {
        removeStorage('session', SESSION_KEYS.selected);
        renderHistory(user);
        showToast('Your history has been cleared.', 'success');
    } else {
        showToast('Your history could not be cleared.', 'error');
    }
}

/* =====================================================================
   17. AMORTIZATION SCHEDULE MODULE AND CSV DOWNLOAD
   ===================================================================== */

function renderSchedule(user) {
    const calc = getSelectedCalculation(user);

    if (!calc) {
        el.scheduleEmpty.classList.remove('hidden');
        el.scheduleContent.classList.add('hidden');
        el.scheduleBody.textContent = '';
        return;
    }

    el.scheduleEmpty.classList.add('hidden');
    el.scheduleContent.classList.remove('hidden');

    const loan = computeLoan(calc.amount, calc.rate, calc.totalMonths);

    let info = formatAmount(calc.amount) + ' at ' + formatRate(calc.rate) + ' for ' +
        formatTenure(calc.totalMonths) + ' (' + calc.totalMonths + ' instalments). Monthly EMI: ' +
        formatCurrency(loan.emi) + '.';

    const lastPayment = loan.schedule[loan.schedule.length - 1].payment;
    if (lastPayment !== loan.emi) {
        info += ' The final instalment is ' + formatCurrency(lastPayment) + ' (adjusted for rounding).';
    }
    setText(el.scheduleInfo, info);

    el.scheduleBody.textContent = '';
    const fragment = document.createDocumentFragment();

    loan.schedule.forEach(function (row) {
        const tableRow = document.createElement('tr');
        tableRow.append(
            createCell(String(row.month)),
            createCell(formatCurrency(row.opening)),
            createCell(formatCurrency(row.payment)),
            createCell(formatCurrency(row.principal)),
            createCell(formatCurrency(row.interest)),
            createCell(formatCurrency(row.closing))
        );
        fragment.appendChild(tableRow);
    });

    el.scheduleBody.appendChild(fragment);
}

function downloadScheduleCsv() {
    const user = requireAuth();
    if (!user) {
        return;
    }

    const calc = getSelectedCalculation(user);
    if (!calc) {
        showToast('Please calculate an EMI first.', 'error');
        return;
    }

    try {
        const loan = computeLoan(calc.amount, calc.rate, calc.totalMonths);

        /* Plain numbers (no ₹ sign or commas) so Excel and Google Sheets can use them. */
        const lines = [
            'Month,Opening Balance (INR),EMI (INR),Principal (INR),Interest (INR),Closing Balance (INR)'
        ];

        let totalPrincipal = 0;
        loan.schedule.forEach(function (row) {
            totalPrincipal += row.principal;
            lines.push([
                row.month,
                row.opening.toFixed(2),
                row.payment.toFixed(2),
                row.principal.toFixed(2),
                row.interest.toFixed(2),
                row.closing.toFixed(2)
            ].join(','));
        });

        lines.push([
            'Total', '',
            loan.totalPayment.toFixed(2),
            round2(totalPrincipal).toFixed(2),
            loan.totalInterest.toFixed(2),
            ''
        ].join(','));

        const csvText = lines.join('\r\n');
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        const fileName = 'LoanEase_Schedule_' + Math.round(calc.amount) + '_' +
            parseFloat(calc.rate.toFixed(2)) + 'pct_' + calc.totalMonths + 'months.csv';

        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);

        showToast('Your CSV file is downloading.', 'success');
    } catch (error) {
        showToast('The CSV file could not be created.', 'error');
    }
}

/* =====================================================================
   18. DASHBOARD MODULE
   ===================================================================== */

function renderDashboard(user) {
    const history = getUserHistory(user.email);
    const hasRecords = history.length > 0;

    setText(el.welcomeName, user.fullName);
    setText(el.statTotalCalcs, String(history.length));

    const totalAmount = history.reduce(function (sum, record) { return sum + record.amount; }, 0);
    setText(el.statTotalAmount, formatAmount(round2(totalAmount)));
    setText(el.statLatestEmi, hasRecords ? formatCurrency(history[0].emi) : formatAmount(0));

    /* Latest calculation */
    el.latestEmpty.classList.toggle('hidden', hasRecords);
    el.latestDetails.classList.toggle('hidden', !hasRecords);

    if (hasRecords) {
        const latest = history[0];
        setText(el.latestDate, formatDateTime(latest.createdAt));
        setText(el.latestAmount, formatAmount(latest.amount));
        setText(el.latestRate, formatRate(latest.rate));
        setText(el.latestTenure, formatTenure(latest.totalMonths));
        setText(el.latestEmi, formatCurrency(latest.emi));
        setText(el.latestInterest, formatCurrency(latest.totalInterest));
        setText(el.latestTotal, formatCurrency(latest.totalPayment));
    }

    /* Recent calculations (latest five) */
    el.recentEmpty.classList.toggle('hidden', hasRecords);
    el.recentTableWrapper.classList.toggle('hidden', !hasRecords);
    el.recentBody.textContent = '';

    const fragment = document.createDocumentFragment();
    history.slice(0, 5).forEach(function (record) {
        const row = document.createElement('tr');
        row.append(
            createCell(formatDateTime(record.createdAt)),
            createCell(formatAmount(record.amount)),
            createCell(formatRate(record.rate)),
            createCell(formatTenure(record.totalMonths)),
            createCell(formatCurrency(record.emi)),
            createCell(formatCurrency(record.totalPayment))
        );
        fragment.appendChild(row);
    });
    el.recentBody.appendChild(fragment);
}

/* =====================================================================
   19. PROFILE MODULE
   ===================================================================== */

function renderProfile(user) {
    setText(el.profileAvatar, getInitial(user.fullName));
    setText(el.profileHeading, user.fullName);
    setText(el.profileName, user.fullName);
    setText(el.profileEmail, user.email);
    setText(el.profilePhone, formatPhone(user.phone));
    setText(el.profileSince, formatLongDate(user.createdAt));
    setText(el.profileCalcCount, String(getUserHistory(user.email).length));
}

/* =====================================================================
   20. EVENT LISTENERS
   ===================================================================== */

function bindEvents() {
    /* Buttons with data-view-target (Login, Register, Back to Home ...)
       and data-module (sidebar, quick navigation, "Go to Calculator" ...) */
    document.addEventListener('click', function (event) {
        const viewButton = event.target.closest('[data-view-target]');
        if (viewButton) {
            event.preventDefault();
            handleViewTarget(viewButton.dataset.viewTarget);
            return;
        }

        const moduleButton = event.target.closest('[data-module]');
        if (moduleButton) {
            event.preventDefault();
            navigateToModule(moduleButton.dataset.module);
        }
    });

    /* Landing page menu */
    el.landingMenuToggle.addEventListener('click', toggleLandingMenu);
    el.landingNav.addEventListener('click', function (event) {
        if (event.target.closest('a')) {
            closeLandingMenu();
        }
    });

    /* Dashboard sidebar */
    el.sidebarToggle.addEventListener('click', toggleSidebar);
    el.sidebarOverlay.addEventListener('click', closeSidebar);

    /* Logout buttons */
    el.sidebarLogoutBtn.addEventListener('click', handleLogout);
    el.profileLogoutBtn.addEventListener('click', handleLogout);

    /* Forms */
    el.registerForm.addEventListener('submit', handleRegister);
    el.loginForm.addEventListener('submit', handleLogin);
    el.emiForm.addEventListener('submit', handleCalculate);
    el.compareForm.addEventListener('submit', handleCompare);

    /* Calculator buttons */
    el.resetBtn.addEventListener('click', resetCalculatorForm);
    el.goAnalysisBtn.addEventListener('click', function () { navigateToModule('analysis'); });
    el.goScheduleBtn.addEventListener('click', function () { navigateToModule('schedule'); });

    /* Compare, history and schedule buttons */
    el.compareResetBtn.addEventListener('click', resetCompareForm);
    el.historyBody.addEventListener('click', handleHistoryAction);
    el.clearHistoryBtn.addEventListener('click', handleClearHistory);
    el.downloadCsvBtn.addEventListener('click', downloadScheduleCsv);

    /* Remove error messages while the user types */
    bindLiveClear(['loginEmail'], 'loginEmailError', 'loginFormError');
    bindLiveClear(['loginPassword'], 'loginPasswordError', 'loginFormError');
    bindLiveClear(['registerName'], 'registerNameError', 'registerFormError');
    bindLiveClear(['registerEmail'], 'registerEmailError', 'registerFormError');
    bindLiveClear(['registerPhone'], 'registerPhoneError', 'registerFormError');
    bindLiveClear(['registerPassword'], 'registerPasswordError', 'registerFormError');
    bindLiveClear(['registerConfirm'], 'registerConfirmError', 'registerFormError');
    bindLiveClear(['loanAmount'], 'loanAmountError');
    bindLiveClear(['interestRate'], 'interestRateError');
    bindLiveClear(['tenureYears', 'tenureMonths'], 'tenureError');
    bindLiveClear(['amountA'], 'amountAError');
    bindLiveClear(['rateA'], 'rateAError');
    bindLiveClear(['yearsA', 'monthsA'], 'tenureAError');
    bindLiveClear(['amountB'], 'amountBError');
    bindLiveClear(['rateB'], 'rateBError');
    bindLiveClear(['yearsB', 'monthsB'], 'tenureBError');

    /* Browser events */
    window.addEventListener('hashchange', handleHashChange);

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            closeLandingMenu();
            closeSidebar();
        }
    });

    window.addEventListener('resize', function () {
        if (window.innerWidth > 820) {
            closeLandingMenu();
        }
        if (window.innerWidth > 992) {
            closeSidebar();
        }
    });
}

/* =====================================================================
   21. START-UP
   ===================================================================== */

function init() {
    cacheElements();

    document.querySelectorAll('.current-year').forEach(function (item) {
        item.textContent = String(new Date().getFullYear());
    });

    bindEvents();

    const user = getCurrentUser();
    const routeMatch = ROUTE_PATTERN.exec(window.location.hash);
    const requestedModule = routeMatch && MODULES[routeMatch[1]] ? routeMatch[1] : null;

    if (user) {
        /* A valid session exists in this tab: go straight to the dashboard. */
        navigateToModule(requestedModule || 'dashboard');
    } else {
        showView('landing');
        if (requestedModule) {
            /* Someone opened a dashboard address without logging in. */
            window.location.hash = '';
            redirectToLogin();
        }
    }
}

document.addEventListener('DOMContentLoaded', init);