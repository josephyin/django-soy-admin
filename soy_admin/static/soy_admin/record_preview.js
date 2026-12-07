(() => {
    const dialog = document.querySelector(".soy-record-dialog");
    if (!dialog || typeof dialog.showModal !== "function") return;

    const heading = dialog.querySelector("h2");
    const feedback = dialog.querySelector("[role=status]");
    const content = dialog.querySelector("[data-soy-record-content]");
    const body = dialog.querySelector(".soy-record-body");
    const back = dialog.querySelector("[data-soy-record-back]");
    const full = dialog.querySelector("[data-soy-record-full]");
    const genericTitle = heading.textContent;
    const fallbackLabel = full.textContent;
    let pending;
    let opener;
    const parents = [];

    // Only opt in native row links whose destination matches that row's detail action.
    // File links, relationship selectors and other actions retain their own behavior.
    const linkColumns = new Set((dialog.dataset.rowLinkColumns || "").match(/\d+/g));
    document.querySelectorAll("#result_list a[data-soy-record-link]").forEach(action => {
        const row = action.closest("tr");
        const rowLinks = [...row.querySelectorAll(":scope > th > a[href], :scope > td > a[href]")].filter(link =>
            (link.parentElement.tagName === "TH" || linkColumns.has(String(link.parentElement.cellIndex))) &&
            link !== action && link.origin === action.origin && link.pathname === action.pathname &&
            !link.matches("[data-popup-opener], [target], [download]")
        );
        if (rowLinks.length) {
            action.href = rowLinks[0].href;
            action.dataset.soyRecordTitle = rowLinks[0].textContent.trim();
            rowLinks.forEach(link => {
                link.dataset.soyRecordLink = "";
                link.dataset.soyRecordTitle = action.dataset.soyRecordTitle;
                link.setAttribute("aria-haspopup", "dialog");
            });
        }
    });

    document.addEventListener("click", async event => {
        const link = event.target.closest("a[data-soy-record-link]");
        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey || link.origin !== location.origin ||
            link.matches("[target], [download], [data-popup-opener]")) return;
        event.preventDefault();

        pending?.abort();
        const controller = new AbortController();
        pending = controller;
        if (dialog.open) {
            parents.push({fields: content.firstElementChild, title: heading.textContent, url: full.href,
                          action: full.textContent, scroll: body.scrollTop, link});
            back.hidden = false;
            back.focus();
        }
        heading.textContent = link.dataset.soyRecordTitle || link.textContent.trim() || genericTitle;
        feedback.textContent = dialog.dataset.loading;
        content.replaceChildren();
        full.textContent = fallbackLabel;
        full.href = link.href;
        if (!dialog.open) {
            opener = link;
            dialog.showModal();
        }
        body.scrollTop = 0;

        try {
            const response = await fetch(link.href, {headers: {"X-Soy-Preview": "1"}, signal: controller.signal});
            if (!response.ok || response.redirected) throw new Error();
            const doc = new DOMParser().parseFromString(await response.text(), "text/html");
            const fields = doc.querySelector("[data-soy-record-detail]");
            if (!fields) throw new Error();
            if (controller.signal.aborted) return;
            feedback.textContent = "";
            full.textContent = fields.dataset.action;
            content.replaceChildren(fields);
        } catch {
            if (!controller.signal.aborted) feedback.textContent = dialog.dataset.failed;
        }
    });

    back.addEventListener("click", () => {
        const parent = parents.pop();
        if (!parent) return;
        pending?.abort();
        heading.textContent = parent.title;
        full.href = parent.url;
        full.textContent = parent.action;
        feedback.textContent = "";
        content.replaceChildren(parent.fields);
        back.hidden = !parents.length;
        body.scrollTop = parent.scroll;
        parent.link.focus({preventScroll: true});
    });

    dialog.addEventListener("close", () => {
        pending?.abort();
        parents.length = 0;
        back.hidden = true;
        content.replaceChildren();
        opener?.focus();
    });
})();
