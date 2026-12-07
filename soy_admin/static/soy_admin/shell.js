"use strict";

(() => {
    const body = document.body;
    const toggle = body.querySelector(".soy-menu-toggle");
    const rail = body.querySelector(".soy-rail");
    const overlay = body.querySelector(".soy-overlay");
    const tabs = body.querySelector(".soy-tabs");
    const account = body.querySelector(".soy-account");

    if (toggle && rail && overlay) {
        const mobile = window.matchMedia("(max-width: 767px)");
        const key = "soy-admin:collapsed:" + (tabs?.dataset.home || location.pathname);
        const drawerBackground = [...rail.parentElement.children].filter(element =>
            element !== rail && element !== overlay && element.tagName !== "DIALOG" && !element.inert);
        let collapsed = false;
        try { collapsed = localStorage.getItem(key) === "true"; } catch { /* Storage is optional. */ }

        function updateSidebar(openMobile = false) {
            body.classList.toggle("soy-collapsed", !mobile.matches && collapsed);
            body.classList.toggle("soy-menu-open", mobile.matches && openMobile);
            const modal = mobile.matches && openMobile;
            overlay.hidden = !modal;
            for (const element of drawerBackground) element.inert = modal;
            if (modal) {
                rail.setAttribute("role", "dialog");
                rail.setAttribute("aria-modal", "true");
                rail.setAttribute("aria-label", rail.querySelector("nav").getAttribute("aria-label"));
            } else {
                rail.removeAttribute("role");
                rail.removeAttribute("aria-modal");
                rail.removeAttribute("aria-label");
            }
            toggle.setAttribute("aria-expanded", String(mobile.matches ? openMobile : !collapsed));
        }

        function saveCollapsed(value) {
            collapsed = value;
            try { localStorage.setItem(key, String(value)); } catch { /* Keep the in-memory preference. */ }
            updateSidebar();
        }

        function dismissMobile() {
            updateSidebar();
            toggle.focus();
        }

        toggle.addEventListener("click", () => {
            if (mobile.matches) {
                const open = !body.classList.contains("soy-menu-open");
                updateSidebar(open);
                if (open) rail.querySelector("a")?.focus();
            } else {
                saveCollapsed(!collapsed);
            }
        });
        rail.addEventListener("click", (event) => {
            const summary = event.target.closest(".soy-group summary");
            if (summary && body.classList.contains("soy-collapsed")) {
                event.preventDefault();
                saveCollapsed(false);
                summary.parentElement.open = true;
            }
        });
        rail.querySelector(".soy-rail-close").addEventListener("click", dismissMobile);
        overlay.addEventListener("click", dismissMobile);
        document.addEventListener("keydown", (event) => {
            if (!body.classList.contains("soy-menu-open") || document.querySelector("dialog[open]")) return;
            if (event.key === "Escape") dismissMobile();
            if (event.key === "Tab") {
                const controls = [...rail.querySelectorAll("a[href], summary, button")].filter(el => el.getClientRects().length);
                const first = controls[0];
                const last = controls.at(-1);
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });
        mobile.addEventListener("change", () => updateSidebar());
        updateSidebar();
    }

    document.addEventListener("click", (event) => {
        if (account?.open && !account.contains(event.target)) account.open = false;
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && account?.open) {
            account.open = false;
            account.querySelector("summary").focus();
        }
    });

    const fullscreen = document.getElementById("soy-fullscreen");
    if (fullscreen && document.fullscreenEnabled) {
        fullscreen.hidden = false;
        fullscreen.addEventListener("click", async () => {
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
            } catch { /* A browser or embedding host may decline the request. */ }
        });
        document.addEventListener("fullscreenchange", () =>
            fullscreen.setAttribute("aria-pressed", String(Boolean(document.fullscreenElement))));
    }
    const focusMode = document.getElementById("soy-focus-mode");
    if (focusMode) {
        focusMode.hidden = false;
        function setFocusMode(enabled) {
            body.classList.toggle("soy-focus-mode", enabled);
            focusMode.setAttribute("aria-pressed", String(enabled));
        }
        focusMode.addEventListener("click", () => setFocusMode(!body.classList.contains("soy-focus-mode")));
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]") &&
                body.classList.contains("soy-focus-mode")) {
                setFocusMode(false);
                focusMode.focus();
            }
        });
    }

    // Rebuild labels from the current, authorized menu on each navigation.
    // Only exact sidebar destinations enter storage. Object IDs, titles, and search terms stay on the page.
    if (!tabs || !rail || !tabs.dataset.scope) return;
    const storageKey = "soy-admin:tabs:" + tabs.dataset.home;
    const allowed = new Map();
    for (const anchor of rail.querySelectorAll(".soy-group a, .soy-direct")) {
        const url = new URL(anchor.href);
        if (url.origin === location.origin) allowed.set(url.pathname, anchor);
    }
    const tabList = tabs.querySelector(".soy-tab-list") || tabs;
    const current = tabList.querySelector(".soy-current-tab");
    const active = allowed.has(location.pathname) ? location.pathname : null;

    function pageParams(search) {
        const result = new URLSearchParams();
        const params = new URLSearchParams(search);
        for (const name of ["p", "page", "o"]) {
            const value = params.get(name);
            if (value && /^-?\d+(?:\.-?\d+)*$/.test(value)) result.set(name, value);
        }
        const query = result.toString();
        return query ? "?" + query : "";
    }

    let entries = [];
    try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey));
        if (saved?.scope === tabs.dataset.scope && Array.isArray(saved.entries)) {
            entries = saved.entries.filter((entry) => Array.isArray(entry) && allowed.has(entry[0]));
        }
    } catch { /* A restricted browser can still navigate using the server-rendered tabs. */ }
    if (active) {
        const index = entries.findIndex(([path]) => path === active);
        const value = [active, pageParams(location.search)];
        if (index < 0) entries.push(value);
        else entries[index] = value;
    }

    function save() {
        try {
            sessionStorage.setItem(storageKey, JSON.stringify({scope: tabs.dataset.scope, entries}));
        } catch { /* Storage is optional. */ }
    }

    function drawTabs() {
        for (const node of tabs.querySelectorAll(".soy-page-tab")) node.remove();
        if (active && current) current.hidden = true;
        for (const [path, query] of entries) {
            const chip = document.createElement("span");
            chip.className = "soy-page-tab";
            if (path === active) chip.setAttribute("aria-current", "page");
            const link = document.createElement("a");
            link.href = path + pageParams(query);
            link.textContent = path === active && current
                ? current.textContent.trim()
                : allowed.get(path).textContent.trim();
            const icon = allowed.get(path).querySelector("svg");
            if (icon) link.prepend(icon.cloneNode(true));
            const close = document.createElement("button");
            close.type = "button";
            close.textContent = "×";
            close.setAttribute("aria-label", tabs.dataset.closeLabel + " " + link.textContent.trim());
            close.addEventListener("click", () => {
                const index = entries.findIndex(([entry]) => entry === path);
                entries.splice(index, 1);
                save();
                if (path === active) {
                    const next = entries[Math.max(0, index - 1)];
                    location.assign(next ? next[0] + pageParams(next[1]) : tabs.dataset.home);
                } else {
                    drawTabs();
                    const remaining = tabs.querySelectorAll(".soy-page-tab button");
                    (remaining[index] || remaining[index - 1] || tabs.querySelector("a")).focus();
                }
            });
            chip.append(link, close);
            tabList.insertBefore(chip, current);
        }
        const selected = tabList.querySelector(".soy-page-tab[aria-current], .soy-current-tab:not([hidden])");
        if (selected && tabList.scrollWidth > tabList.clientWidth) {
            tabList.scrollLeft += selected.getBoundingClientRect().left - tabList.getBoundingClientRect().left -
                (tabList.clientWidth - selected.offsetWidth) / 2;
        }
    }
    save();
    drawTabs();
    account?.querySelector('form')?.addEventListener("submit", () => {
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
    });
})();
