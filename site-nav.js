(function() {
    'use strict';

    const NAV_USER_CACHE_KEY = 'audience-nav-user';

    function normalizePage(pathname) {
        const value = String(pathname || '').trim();
        if (!value) {
            return 'index.html';
        }
        const parts = value.split('/');
        const last = parts[parts.length - 1];
        return last || 'index.html';
    }

    function readCachedUser() {
        try {
            const raw = sessionStorage.getItem(NAV_USER_CACHE_KEY);
            if (!raw) {
                return null;
            }
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                return null;
            }
            if (!parsed.username && !parsed.email) {
                return null;
            }
            return parsed;
        } catch (_) {
            return null;
        }
    }

    function writeCachedUser(user) {
        try {
            if (!user) {
                sessionStorage.removeItem(NAV_USER_CACHE_KEY);
                return;
            }
            sessionStorage.setItem(NAV_USER_CACHE_KEY, JSON.stringify({
                username: String(user.username || ''),
                email: String(user.email || ''),
                role: String(user.role || ''),
                offline: !!user.offline
            }));
        } catch (_) {
            // ignore storage issues
        }
    }

    function isInitiallyDark() {
        const root = document.documentElement;
        if (root.classList.contains('theme-dark')) {
            return true;
        }
        if (root.classList.contains('theme-light')) {
            return false;
        }
        return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }

    function getNavItems(user) {
        const items = [];
        if (user) {
            items.push({
                href: 'index.html',
                label: 'Questionnaires',
                activePages: ['index.html'],
                exactPage: 'index.html'
            });
        }
        items.push(
            {
                href: 'app.html',
                label: 'Applications',
                activePages: ['app.html', 'nouveautes.html'],
                exactPage: 'app.html'
            },
            {
                href: 'aide.html',
                label: 'Aide',
                activePages: ['aide.html'],
                exactPage: 'aide.html'
            },
            {
                href: 'contact.html',
                label: 'Contact',
                activePages: ['contact.html'],
                exactPage: 'contact.html'
            }
        );
        return items;
    }

    function createNavLink(item, currentPage, className) {
        const link = document.createElement('a');
        link.className = className;
        link.href = item.href;
        link.textContent = item.label;
        if (item.activePages.indexOf(currentPage) !== -1) {
            link.classList.add('is-current');
        }
        if (currentPage === item.exactPage) {
            link.setAttribute('aria-current', 'page');
        }
        return link;
    }

    function getUserDisplayName(user) {
        const username = String((user && user.username) || '').trim();
        if (username) {
            return username;
        }
        const email = String((user && user.email) || '').trim();
        if (email) {
            const atIndex = email.indexOf('@');
            return atIndex > 0 ? email.slice(0, atIndex) : email;
        }
        return 'Compte';
    }

    function getUserInitial(displayName) {
        const match = String(displayName || '').match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]/);
        return (match ? match[0] : 'A').toUpperCase();
    }

    function closeAccountDropdown() {
        const bar = document.getElementById('accountBar');
        if (!bar) {
            return;
        }
        const btn = bar.querySelector('.account-menu-btn');
        const menu = bar.querySelector('#accountDropdownMenu');
        if (btn) {
            btn.setAttribute('aria-expanded', 'false');
        }
        if (menu) {
            menu.hidden = true;
            menu.classList.remove('is-open');
        }
    }

    function closeMobileDrawer() {
        const bar = document.getElementById('accountBar');
        if (!bar) {
            return;
        }
        const burger = bar.querySelector('.account-burger-btn');
        const drawer = bar.querySelector('#accountMobileDrawer');
        if (burger) {
            burger.setAttribute('aria-expanded', 'false');
            burger.setAttribute('aria-label', 'Ouvrir le menu');
            burger.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        }
        if (drawer) {
            drawer.hidden = true;
            drawer.classList.remove('is-open');
        }
    }

    function ensureBarStructure() {
        const bar = document.getElementById('accountBar');
        if (!bar) {
            return null;
        }

        let nav = bar.querySelector('.account-nav');
        if (!nav) {
            nav = document.createElement('nav');
            nav.className = 'account-nav';
            nav.setAttribute('aria-label', 'Navigation principale');
            bar.replaceChildren(nav);
        }

        let brand = nav.querySelector('.account-brand');
        if (!brand) {
            brand = document.createElement('a');
            brand.className = 'account-brand';
            brand.href = 'index.html';
            brand.setAttribute('aria-label', "Audience — Retour à l'accueil");
            brand.textContent = 'Audience';
            nav.appendChild(brand);
        }

        let linksWrap = nav.querySelector('.account-links');
        if (!linksWrap) {
            linksWrap = document.createElement('div');
            linksWrap.className = 'account-links';
            nav.appendChild(linksWrap);
        }

        let right = nav.querySelector('.account-right');
        if (!right) {
            right = document.createElement('div');
            right.className = 'account-right';
            nav.appendChild(right);
        }

        let authSlot = right.querySelector('.account-auth-slot');
        if (!authSlot) {
            authSlot = document.createElement('div');
            authSlot.className = 'account-auth-slot';
            right.insertBefore(authSlot, right.firstChild);
        }

        let themeButton = right.querySelector('#themeToggle');
        if (!themeButton) {
            const dark = isInitiallyDark();
            const themeLabel = dark ? 'Activer le mode clair' : 'Activer le mode sombre';
            themeButton = document.createElement('button');
            themeButton.type = 'button';
            themeButton.id = 'themeToggle';
            themeButton.className = 'theme-toggle theme-toggle-inline';
            themeButton.setAttribute('aria-label', themeLabel);
            themeButton.setAttribute('data-tooltip', themeLabel);
            themeButton.innerHTML = dark
                ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
                : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
            right.appendChild(themeButton);
        }

        let burger = right.querySelector('.account-burger-btn');
        if (!burger) {
            burger = document.createElement('button');
            burger.type = 'button';
            burger.className = 'account-burger-btn';
            burger.setAttribute('aria-label', 'Ouvrir le menu');
            burger.setAttribute('aria-expanded', 'false');
            burger.setAttribute('aria-controls', 'accountMobileDrawer');
            burger.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
            right.appendChild(burger);
        }

        let drawer = nav.querySelector('#accountMobileDrawer');
        if (!drawer) {
            drawer = document.createElement('div');
            drawer.id = 'accountMobileDrawer';
            drawer.className = 'account-mobile-drawer';
            drawer.hidden = true;
            nav.appendChild(drawer);
        }

        bar.classList.remove('hidden');

        return { bar, nav, brand, linksWrap, right, authSlot, themeButton, burger, drawer };
    }

    function buildAccountDropdown(user, currentPage) {
        const wrap = document.createElement('div');
        wrap.className = 'account-menu-wrap';

        const displayName = getUserDisplayName(user);
        const initial = getUserInitial(displayName);
        const isAdmin = String(user.role || '') === 'admin';
        const isOnAccountPage = currentPage === 'profile.php' || currentPage === 'admin.php';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'account-menu-btn' + (isOnAccountPage ? ' is-current' : '');
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-controls', 'accountDropdownMenu');

        const avatar = document.createElement('span');
        avatar.className = 'account-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        avatar.textContent = initial;

        const label = document.createElement('span');
        label.className = 'account-menu-label';
        label.textContent = displayName;

        const chevron = document.createElement('i');
        chevron.className = 'fa-solid fa-chevron-down account-menu-chevron';
        chevron.setAttribute('aria-hidden', 'true');

        btn.append(avatar, label, chevron);

        const menu = document.createElement('div');
        menu.id = 'accountDropdownMenu';
        menu.className = 'account-dropdown';
        menu.hidden = true;

        const head = document.createElement('div');
        head.className = 'account-dropdown-head';
        const headName = document.createElement('span');
        headName.className = 'account-dropdown-name';
        headName.textContent = displayName;
        head.appendChild(headName);

        const email = String(user.email || '').trim();
        const metaText = isAdmin ? 'Administrateur' : (email && email !== displayName ? email : '');
        if (metaText) {
            const headMeta = document.createElement('span');
            headMeta.className = 'account-dropdown-meta';
            headMeta.textContent = metaText;
            head.appendChild(headMeta);
        }
        menu.appendChild(head);

        const profileLink = document.createElement('a');
        profileLink.className = 'account-dropdown-item' + (currentPage === 'profile.php' ? ' is-current' : '');
        profileLink.href = 'profile.php';
        if (currentPage === 'profile.php') {
            profileLink.setAttribute('aria-current', 'page');
        }
        profileLink.innerHTML = '<i class="fa-solid fa-user" aria-hidden="true"></i><span>Mon profil</span>';
        menu.appendChild(profileLink);

        if (isAdmin) {
            const adminLink = document.createElement('a');
            adminLink.className = 'account-dropdown-item' + (currentPage === 'admin.php' ? ' is-current' : '');
            adminLink.href = 'admin.php';
            if (currentPage === 'admin.php') {
                adminLink.setAttribute('aria-current', 'page');
            }
            adminLink.innerHTML = '<i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>Administration</span>';
            menu.appendChild(adminLink);
        }

        if (!user.offline) {
            const sep = document.createElement('div');
            sep.className = 'account-dropdown-sep';
            sep.setAttribute('role', 'separator');
            menu.appendChild(sep);

            const logoutLink = document.createElement('a');
            logoutLink.className = 'account-dropdown-item is-danger';
            logoutLink.href = 'logout.php';
            logoutLink.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i><span>Se déconnecter</span>';
            logoutLink.addEventListener('click', function() {
                writeCachedUser(null);
            });
            menu.appendChild(logoutLink);
        }

        wrap.append(btn, menu);
        return wrap;
    }

    function renderAccountBar(user) {
        const structure = ensureBarStructure();
        if (!structure) {
            return;
        }

        const currentPage = normalizePage(window.location.pathname);
        const navItems = getNavItems(user);

        structure.linksWrap.replaceChildren(...navItems.map(function(item) {
            return createNavLink(item, currentPage, 'account-nav-link');
        }));

        structure.drawer.replaceChildren(...navItems.map(function(item) {
            return createNavLink(item, currentPage, 'account-drawer-link');
        }));

        if (user) {
            structure.authSlot.replaceChildren(buildAccountDropdown(user, currentPage));
        } else if (currentPage !== 'setup_admin.php') {
            const loginBtn = document.createElement('a');
            loginBtn.className = 'account-login-btn' + (currentPage === 'login.php' ? ' is-current' : '');
            loginBtn.href = 'login.php';
            loginBtn.textContent = 'Connexion';
            if (currentPage === 'login.php') {
                loginBtn.setAttribute('aria-current', 'page');
            }
            structure.authSlot.replaceChildren(loginBtn);
        } else {
            structure.authSlot.replaceChildren();
        }
    }

    async function fetchCurrentUser() {
        try {
            const response = await fetch('auth_me.php', {
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json'
                }
            });
            if (!response.ok) {
                return null;
            }
            const data = await response.json();
            if (!data || !data.success || !data.user) {
                return null;
            }
            return data.user;
        } catch (_) {
            return null;
        }
    }

    // Shown once per account, until the user accepts the terms of use.
    function showTermsDialog() {
        if (document.getElementById('termsDialog') || typeof HTMLDialogElement !== 'function') {
            return;
        }
        const dialog = document.createElement('dialog');
        dialog.id = 'termsDialog';
        dialog.className = 'terms-dialog';
        dialog.setAttribute('aria-labelledby', 'termsDialogTitle');
        dialog.innerHTML =
            '<form method="dialog" class="terms-dialog-panel">' +
                '<h2 id="termsDialogTitle">Conditions d’utilisation</h2>' +
                '<p>Bienvenue sur Audience ! Avant de commencer, merci de prendre connaissance des conditions d’utilisation. En résumé :</p>' +
                '<ul>' +
                    '<li>le site est fourni «&nbsp;en l’état&nbsp;», sans garantie de disponibilité : exportez régulièrement vos questionnaires ;</li>' +
                    '<li>vous êtes seul(e) responsable des contenus que vous publiez (questions, images, vidéos, liens) et de leur usage ;</li>' +
                    '<li>vous vous engagez à respecter le droit d’auteur, le droit à l’image et les données personnelles de vos participants.</li>' +
                '</ul>' +
                '<p><a href="conditions-utilisation.html" target="_blank" rel="noopener">Lire les conditions d’utilisation complètes</a></p>' +
                '<label class="terms-dialog-check"><input type="checkbox" id="termsDialogCheck"> J’ai lu et j’accepte les conditions d’utilisation</label>' +
                '<p class="terms-dialog-error" id="termsDialogError" role="alert" hidden></p>' +
                '<div class="terms-dialog-actions">' +
                    '<a class="terms-dialog-secondary" href="logout.php">Refuser et se déconnecter</a>' +
                    '<button type="submit" class="terms-dialog-accept" id="termsDialogAccept" disabled>Accepter</button>' +
                '</div>' +
            '</form>';
        document.body.appendChild(dialog);

        const check = dialog.querySelector('#termsDialogCheck');
        const accept = dialog.querySelector('#termsDialogAccept');
        const error = dialog.querySelector('#termsDialogError');
        check.addEventListener('change', function() { accept.disabled = !check.checked; });
        // Escape must not close the dialog: the terms have to be answered. Browsers may
        // ignore preventDefault on "cancel", so a dialog closed without acceptance reopens.
        let accepted = false;
        dialog.addEventListener('cancel', function(event) { event.preventDefault(); });
        dialog.addEventListener('keydown', function(event) {
            if (event.key === 'Escape') { event.preventDefault(); }
        });
        dialog.addEventListener('close', function() {
            if (!accepted && dialog.isConnected) { dialog.showModal(); }
        });
        dialog.querySelector('form').addEventListener('submit', async function(event) {
            event.preventDefault();
            accept.disabled = true;
            error.hidden = true;
            try {
                const response = await fetch('accept_terms.php', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Accept': 'application/json' }
                });
                const data = await response.json().catch(function() { return null; });
                if (!response.ok || !data || !data.success) {
                    throw new Error(data && data.error ? data.error : 'Erreur inattendue.');
                }
                accepted = true;
                dialog.close();
                dialog.remove();
            } catch (failure) {
                error.textContent = 'Votre acceptation n’a pas pu être enregistrée. ' + failure.message;
                error.hidden = false;
                accept.disabled = !check.checked;
            }
        });
        dialog.showModal();
    }

    document.addEventListener('click', function(event) {
        const bar = document.getElementById('accountBar');
        if (!bar) {
            return;
        }
        const target = event.target;

        const menuBtn = target.closest('.account-menu-btn');
        if (menuBtn && bar.contains(menuBtn)) {
            event.stopPropagation();
            closeMobileDrawer();
            const menu = bar.querySelector('#accountDropdownMenu');
            if (!menu) {
                return;
            }
            const willOpen = menu.hidden;
            menu.hidden = !willOpen;
            menu.classList.toggle('is-open', willOpen);
            menuBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            return;
        }

        const burgerBtn = target.closest('.account-burger-btn');
        if (burgerBtn && bar.contains(burgerBtn)) {
            event.stopPropagation();
            closeAccountDropdown();
            const drawer = bar.querySelector('#accountMobileDrawer');
            if (!drawer) {
                return;
            }
            const willOpen = drawer.hidden;
            drawer.hidden = !willOpen;
            drawer.classList.toggle('is-open', willOpen);
            burgerBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            burgerBtn.setAttribute('aria-label', willOpen ? 'Fermer le menu' : 'Ouvrir le menu');
            burgerBtn.innerHTML = willOpen
                ? '<i class="fa-solid fa-xmark" aria-hidden="true"></i>'
                : '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
            return;
        }

        if (!target.closest('.account-menu-wrap')) {
            closeAccountDropdown();
        }
        if (!target.closest('#accountMobileDrawer')) {
            closeMobileDrawer();
        }
    });

    document.addEventListener('keydown', function(event) {
        if (event.key !== 'Escape') {
            return;
        }
        const bar = document.getElementById('accountBar');
        if (!bar) {
            return;
        }
        const menu = bar.querySelector('#accountDropdownMenu');
        if (menu && !menu.hidden) {
            closeAccountDropdown();
            const btn = bar.querySelector('.account-menu-btn');
            if (btn) {
                btn.focus();
            }
            return;
        }
        const drawer = bar.querySelector('#accountMobileDrawer');
        if (drawer && !drawer.hidden) {
            closeMobileDrawer();
            const burger = bar.querySelector('.account-burger-btn');
            if (burger) {
                burger.focus();
            }
        }
    });

    window.addEventListener('resize', function() {
        if (window.innerWidth > 720) {
            closeMobileDrawer();
        }
    });

    async function hydrateUser() {
        const user = await fetchCurrentUser();
        writeCachedUser(user);
        renderAccountBar(user);
        // The terms page itself stays readable.
        if (user && user.termsAccepted === false && normalizePage(window.location.pathname) !== 'conditions-utilisation.html') {
            showTermsDialog();
        }
    }

    // Immediate first paint with cached session state to prevent layout shift.
    renderAccountBar(readCachedUser());

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() {
            renderAccountBar(readCachedUser());
            hydrateUser();
        });
    } else {
        hydrateUser();
    }

    window.addEventListener('audience:user', function(event) {
        const user = event && event.detail ? event.detail.user : null;
        writeCachedUser(user || null);
        renderAccountBar(user || null);
    });
})();
