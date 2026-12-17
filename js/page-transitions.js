(function () {
    var EXIT_MS = 220;
    var entered = false;
    var exiting = false;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function markEntered() {
        if (entered) return;
        entered = true;
        document.documentElement.classList.add('pt-entered');
        document.documentElement.classList.remove('pt-pending');
    }

    function whenFontsReady(callback) {
        function run() {
            if (document.documentElement.classList.contains('loading-fonts')) {
                window.setTimeout(run, 40);
                return;
            }
            callback();
        }

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(run).catch(run);
        } else {
            run();
        }
    }

    function initEnter() {
        if (reduceMotion) {
            markEntered();
            return;
        }

        whenFontsReady(function () {
            requestAnimationFrame(function () {
                requestAnimationFrame(markEntered);
            });
        });
    }

    function isInternalNavLink(anchor) {
        if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return false;
        if (anchor.hasAttribute('data-no-transition')) return false;

        var href = anchor.getAttribute('href');
        if (!href || href.charAt(0) === '#' || href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0) {
            return false;
        }
        if (href.indexOf('javascript:') === 0) return false;

        var url;
        try {
            url = new URL(anchor.href, location.href);
        } catch (_) {
            return false;
        }

        if (url.origin !== location.origin) return false;
        if (url.pathname === location.pathname && url.search === location.search && url.hash) {
            return false;
        }

        return /\.html?$|\/$/.test(url.pathname) || url.pathname.indexOf('.') === -1;
    }

    function navigateWithTransition(url) {
        if (exiting || reduceMotion) {
            location.href = url;
            return;
        }

        exiting = true;
        document.documentElement.classList.add('pt-exiting');
        document.documentElement.classList.remove('pt-entered');

        window.setTimeout(function () {
            location.href = url;
        }, EXIT_MS);
    }

    function initLinkTransitions() {
        document.addEventListener('click', function (event) {
            if (event.defaultPrevented) return;
            if (event.button !== 0) return;
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

            var anchor = event.target.closest('a[href]');
            if (!isInternalNavLink(anchor)) return;

            event.preventDefault();
            navigateWithTransition(anchor.href);
        });
    }

    function initReveal() {
        var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
        if (!revealEls.length) return;

        function show(el) {
            el.classList.add('is-visible');
        }

        if (reduceMotion || !('IntersectionObserver' in window)) {
            revealEls.forEach(show);
            return;
        }

        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    show(entry.target);
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

        revealEls.forEach(function (el) {
            if (!el.classList.contains('is-visible')) observer.observe(el);
        });
    }

    document.documentElement.classList.add('pt-pending');

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            initEnter();
            initLinkTransitions();
            initReveal();
        });
    } else {
        initEnter();
        initLinkTransitions();
        initReveal();
    }

    // bfcache 복귀 시 페이드 상태 복구
    window.addEventListener('pageshow', function (event) {
        if (event.persisted) {
            exiting = false;
            document.documentElement.classList.remove('pt-exiting');
            markEntered();
        }
    });

    // 폰트 로딩 지연 대비
    window.setTimeout(markEntered, 900);
})();
