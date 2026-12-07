"use strict";

(() => {
    const dialog = document.getElementById("soy-menu-search");
    const trigger = document.getElementById("soy-search-open");
    const sidebar = document.getElementById("soy-sidebar");
    const pageSearch = [...document.querySelectorAll("input[data-soy-search-input]")].find(field => {
        const visibleField = field.classList.contains("soy-native-source") ? field.previousElementSibling : field;
        return !field.disabled && !field.readOnly && visibleField?.getClientRects().length;
    });
    const modifier = /Mac|iPad|iPhone/.test(navigator.platform) ? "⌘" : "Ctrl";
    if (pageSearch) {
        pageSearch.setAttribute("aria-keyshortcuts", "/ Control+k Meta+k");
        pageSearch.title = [pageSearch.title, modifier + " K · /"].filter(Boolean).join(" · ");
        for (const hint of pageSearch.form?.querySelectorAll(".soy-search-key") || []) hint.hidden = false;
    }
    function handleSearchShortcut(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey ||
            document.querySelector("dialog[open], [aria-expanded=true][role=combobox]:focus")) return;
        const modified = event.ctrlKey || event.metaKey;
        const slash = event.key === "/" && !modified && !event.shiftKey;
        if (!slash && !(modified && event.key.toLowerCase() === "k")) return;
        const pageSearchFocused = event.target === pageSearch || (pageSearch?.classList.contains("soy-native-source") &&
            pageSearch.previousElementSibling?.contains(event.target));
        if (event.target.isContentEditable ||
            (event.target.closest?.("input, textarea, select, [role=textbox]") &&
            (slash || !pageSearchFocused))) return;
        if (pageSearch && !event.shiftKey) {
            event.preventDefault();
            pageSearch.focus();
            pageSearch.select();
        } else if (!slash && trigger && !trigger.hidden) {
            event.preventDefault();
            trigger.click();
        }
    }
    document.addEventListener("keydown", handleSearchShortcut);
    if (!trigger || !sidebar || !dialog?.showModal) return;

    const input = document.getElementById("soy-search-input");
    const results = dialog.querySelector("[role=listbox]");
    const empty = dialog.querySelector("[role=status]");
    const destinations = [...sidebar.querySelectorAll("a[href]")].filter(link =>
        ["http:", "https:"].includes(link.protocol)
    ).map(link => ({
        link,
        title: link.textContent.trim(),
        group: link.closest("details")?.querySelector("summary")?.textContent.trim() || "",
    }));
    let matches = [];
    let active = 0;

    function select(index, scroll = false) {
        if (!matches.length) return;
        results.children[active].setAttribute("aria-selected", "false");
        active = (index + matches.length) % matches.length;
        const option = results.children[active];
        option.setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", option.id);
        if (scroll) option.scrollIntoView({block: "nearest"});
    }

    function navigate(index) {
        dialog.close();
        matches[index].link.click();
    }

    function filter() {
        const words = input.value.toLocaleLowerCase().trim().split(/\s+/);
        matches = destinations.filter(item => {
            const label = (item.group + " " + item.title).toLocaleLowerCase();
            return words.every(word => label.includes(word));
        });
        active = 0;
        const nodes = matches.map(({link, title, group}, index) => {
            const option = document.createElement("div");
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            option.id = "soy-search-option-" + index;
            const icon = link.querySelector("svg");
            if (icon) option.append(icon.cloneNode(true));
            const name = document.createElement("span");
            name.textContent = title;
            option.append(name);
            if (group) {
                const parent = document.createElement("small");
                parent.textContent = group;
                option.append(parent);
            }
            option.addEventListener("pointermove", () => select(index));
            option.addEventListener("click", () => navigate(index));
            return option;
        });
        results.replaceChildren(...nodes);
        input.removeAttribute("aria-activedescendant");
        select(0);
        empty.hidden = matches.length !== 0;
        results.scrollTop = 0;
    }

    function open() {
        if (dialog.open) return;
        input.value = "";
        input.dispatchEvent(new Event("input", {bubbles: true}));
        dialog.showModal();
        input.focus();
    }

    trigger.hidden = false;
    const menuKeys = pageSearch ? modifier + " ⇧ K" : modifier + " K";
    trigger.querySelector("kbd").textContent = menuKeys;
    trigger.title = trigger.getAttribute("aria-label") + " (" + menuKeys + ")";
    trigger.setAttribute("aria-keyshortcuts", pageSearch ? "Control+Shift+k Meta+Shift+k" : "Control+k Meta+k");
    trigger.addEventListener("click", open);
    dialog.addEventListener("click", event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    input.addEventListener("input", filter);
    dialog.addEventListener("keydown", event => {
        if (!event.target.matches("input")) return;
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            select(active + (event.key === "ArrowDown" ? 1 : -1), true);
        } else if (event.key === "Enter" && matches.length) {
            event.preventDefault();
            navigate(active);
        }
    });
})();
