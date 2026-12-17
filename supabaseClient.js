import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://xtbhjjxdiqhfcdawxbtd.supabase.co';
/* 공개 anon(publishable) 키. service_role 은 브라우저에 넣지 않는다. */
const SUPABASE_ANON_KEY = 'sb_publishable_V7eO89b48hqwvcX1_yMFow_nEic5sF7';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentSession = null;
let readyPromise = null;
const listeners = new Set();

function notify(session) {
    currentSession = session;
    listeners.forEach((fn) => {
        try {
            fn(session);
        } catch (_) {
            /* ignore listener errors */
        }
    });
}

export function getCachedSession() {
    return currentSession;
}

export function onAuthStateChange(callback) {
    listeners.add(callback);
    ensureAuthReady().then(() => callback(currentSession));
    return () => listeners.delete(callback);
}

export async function ensureAuthReady() {
    if (!readyPromise) {
        readyPromise = (async () => {
            const { data, error } = await supabase.auth.getSession();
            if (error) {
                console.error('[supabase] getSession 오류:', error.message);
                notify(null);
            } else {
                notify(data.session || null);
            }

            supabase.auth.onAuthStateChange((_event, session) => {
                notify(session || null);
            });

            return currentSession;
        })();
    }
    return readyPromise;
}

ensureAuthReady();
