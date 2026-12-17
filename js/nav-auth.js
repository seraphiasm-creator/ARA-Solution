import AraAuth from './auth.js';

function renderAuthActions(session) {
    const slot = document.getElementById('auth-actions');
    if (!slot) return;

    const loggedIn = !!(session && session.user);

    if (loggedIn) {
        slot.innerHTML = `
            <a href="mypage.html" class="nav-link">마이페이지</a>
            <button type="button" id="nav-logout-btn" class="nav-link bg-transparent border-0 cursor-pointer">로그아웃</button>
        `;
        const logoutBtn = document.getElementById('nav-logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                logoutBtn.disabled = true;
                const result = await AraAuth.logout();
                if (!result.ok) {
                    alert(result.message);
                    logoutBtn.disabled = false;
                    return;
                }
                location.href = 'index.html';
            });
        }
    } else {
        slot.innerHTML = `
            <a href="login.html" class="nav-auth-btn">로그인</a>
            <a href="signup.html" class="nav-auth-btn nav-auth-btn-primary">회원가입</a>
        `;
    }
}

AraAuth.onAuthStateChange(renderAuthActions);
await AraAuth.ensureAuthReady();
renderAuthActions(await AraAuth.getSession());
