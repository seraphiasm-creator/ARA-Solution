import { supabase, ensureAuthReady, getCachedSession, onAuthStateChange } from '../supabaseClient.js';

function translateAuthError(error) {
    if (!error) return '알 수 없는 오류가 발생했습니다.';
    const message = String(error.message || error.error_description || '').toLowerCase();
    const status = error.status || error.code;

    if (message.includes('invalid login credentials')) {
        return '이메일 또는 비밀번호가 올바르지 않습니다.';
    }
    if (
        message.includes('user already registered')
        || message.includes('already been registered')
        || message.includes('already registered')
        || message.includes('already exists')
    ) {
        return '이미 가입된 이메일입니다. 로그인해 주세요.';
    }
    if (message.includes('email not confirmed')) {
        return '이메일 인증이 완료되지 않았습니다. 받은편지함을 확인해 주세요.';
    }
    if (message.includes('password') && (message.includes('at least') || message.includes('6'))) {
        return '비밀번호는 6자 이상이어야 합니다.';
    }
    if (message.includes('unable to validate email') || message.includes('invalid email')) {
        return '올바른 이메일 주소를 입력해 주세요.';
    }
    if (message.includes('signup is disabled')) {
        return '현재 회원가입이 비활성화되어 있습니다. 관리자에게 문의해 주세요.';
    }
    if (message.includes('rate limit') || status === 429) {
        return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    }
    if (message.includes('network') || message.includes('fetch')) {
        return '네트워크 오류가 발생했습니다. 연결을 확인해 주세요.';
    }

    return error.message || '요청 처리 중 오류가 발생했습니다.';
}

async function getSession() {
    await ensureAuthReady();
    const cached = getCachedSession();
    if (cached) return cached;
    const { data } = await supabase.auth.getSession();
    return data.session || null;
}

async function getUser() {
    const session = await getSession();
    return session?.user || null;
}

/** 로그인된 세션의 user.id · user.email */
async function getCurrentUser() {
    const user = await getUser();
    if (!user) return null;
    return { id: user.id, email: user.email || '' };
}

async function isLoggedIn() {
    return !!(await getUser());
}

async function signup(payload) {
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const storeName = String(payload.storeName || '').trim();
    const managerName = String(payload.managerName || '').trim();
    const businessName = String(payload.businessName || '').trim();
    const ownerName = String(payload.ownerName || '').trim();
    const businessNumber = String(payload.businessNumber || '').trim();
    const contactPhone = String(payload.contactPhone || payload.storePhone || '').trim();

    if (!email || !password || !storeName || !managerName || !businessName || !ownerName || !businessNumber || !contactPhone) {
        return { ok: false, message: '필수 항목을 모두 입력해 주세요.' };
    }
    if (password.length < 6) {
        return { ok: false, message: '비밀번호는 6자 이상이어야 합니다.' };
    }

    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: {
                store_name: storeName,
                manager_name: managerName,
                business_name: businessName,
                owner_name: ownerName,
                business_number: businessNumber,
                store_phone: contactPhone,
                contact_phone: contactPhone
            }
        }
    });

    if (error) {
        return { ok: false, message: translateAuthError(error) };
    }

    const identities = data.user && Array.isArray(data.user.identities) ? data.user.identities : null;
    if (identities && identities.length === 0) {
        return { ok: false, message: '이미 가입된 이메일입니다. 로그인해 주세요.' };
    }

    if (!data.session) {
        return {
            ok: true,
            needsEmailConfirm: true,
            user: data.user || null,
            message: '이메일 인증 메일을 확인해 주세요'
        };
    }

    return {
        ok: true,
        user: data.user,
        session: data.session,
        id: data.user?.id || '',
        email: data.user?.email || email
    };
}

async function login(email, password) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const normalizedPassword = String(password || '');

    if (!normalizedEmail || !normalizedPassword) {
        return { ok: false, message: '이메일과 비밀번호를 입력해 주세요.' };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: normalizedPassword
    });

    if (error) {
        return { ok: false, message: translateAuthError(error) };
    }

    const user = data.user || data.session?.user || null;
    return {
        ok: true,
        user,
        session: data.session,
        id: user?.id || '',
        email: user?.email || normalizedEmail
    };
}

async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) {
        return { ok: false, message: translateAuthError(error) };
    }
    return { ok: true };
}

async function requireLogin(options) {
    const opts = options || {};
    if (await isLoggedIn()) return true;
    const params = new URLSearchParams();
    params.set('next', opts.next || 'pricing.html');
    if (opts.plan) params.set('plan', opts.plan);
    location.href = 'login.html?' + params.toString();
    return false;
}

function mapLicenseStatus(status, expiresAt) {
    const normalized = String(status || '').toLowerCase().trim();
    const expiredByDate = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;

    if (['suspended', '정지', 'stopped', 'blocked'].includes(normalized)) {
        return { key: 'suspended', label: '정지' };
    }
    if (
        expiredByDate ||
        ['expired', '만료', '만료됨', 'inactive'].includes(normalized)
    ) {
        return { key: 'expired', label: '만료됨' };
    }
    if (
        !normalized ||
        ['active', 'valid', '사용중', '이용중', '활성'].includes(normalized)
    ) {
        return { key: 'active', label: '이용중' };
    }
    return { key: 'active', label: '이용중' };
}

function formatExpiresDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function daysRemaining(expiresAt) {
    if (!expiresAt) return null;
    const end = new Date(expiresAt);
    if (Number.isNaN(end.getTime())) return null;
    const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.ceil((endDay - today) / (24 * 60 * 60 * 1000));
}

function maskMachineId(machineId) {
    const raw = String(machineId || '').trim();
    if (!raw) return '';
    if (raw.length <= 8) {
        return raw.slice(0, 2) + '…' + raw.slice(-2);
    }
    return raw.slice(0, 4) + '…' + raw.slice(-4);
}

async function fetchMyLicense() {
    const user = await getUser();
    if (!user) {
        return { ok: false, message: '로그인이 필요합니다.', license: null };
    }

    // plan_name 이 없는 스키마 대비: 먼저 포함 조회, 실패 시 폴백
    let data = null;
    let error = null;

    ({ data, error } = await supabase
        .from('licenses')
        .select('license_key, status, expires_at, plan_name, store_name, manager_name, store_phone, machine_id')
        .eq('user_id', user.id)
        .maybeSingle());

    if (error && /plan_name|column/i.test(String(error.message || ''))) {
        ({ data, error } = await supabase
            .from('licenses')
            .select('license_key, status, expires_at, store_name, manager_name, store_phone, machine_id')
            .eq('user_id', user.id)
            .maybeSingle());
    }

    if (error) {
        console.error('라이선스 조회 상세 오류:', error);
        return {
            ok: false,
            message: '라이선스 정보를 불러오지 못했습니다.',
            detail: error,
            license: null,
            user
        };
    }

    // data === null → 미발급(정상). 오류가 아님.
    return { ok: true, license: data, user };
}

async function resetMyMachineId() {
    const user = await getUser();
    if (!user) {
        return { ok: false, message: '로그인이 필요합니다.' };
    }

    const { error } = await supabase.rpc('reset_my_machine_id');
    if (error) {
        console.error('기기 초기화 RPC 오류:', error);
        return {
            ok: false,
            message: '기기 초기화에 실패했습니다. 잠시 후 다시 시도해 주세요.',
            detail: error
        };
    }

    return { ok: true };
}

/** @deprecated use fetchMyLicense */
async function fetchMyLicenses() {
    const result = await fetchMyLicense();
    return {
        ...result,
        licenses: result.license ? [result.license] : []
    };
}

const AraAuth = {
    getSession,
    getUser,
    getCurrentUser,
    isLoggedIn,
    signup,
    login,
    logout,
    requireLogin,
    fetchMyLicense,
    fetchMyLicenses,
    resetMyMachineId,
    mapLicenseStatus,
    formatExpiresDate,
    daysRemaining,
    maskMachineId,
    onAuthStateChange,
    ensureAuthReady,
    translateAuthError,
    supabase
};

window.AraAuth = AraAuth;

export default AraAuth;
export {
    getSession,
    getUser,
    getCurrentUser,
    isLoggedIn,
    signup,
    login,
    logout,
    requireLogin,
    fetchMyLicense,
    fetchMyLicenses,
    resetMyMachineId,
    mapLicenseStatus,
    formatExpiresDate,
    daysRemaining,
    maskMachineId,
    onAuthStateChange,
    ensureAuthReady,
    translateAuthError,
    supabase
};
