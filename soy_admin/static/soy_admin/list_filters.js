"use strict";

{
    const panel = document.querySelector("#changelist-filter .soy-filter-fields");
    if (panel) {
        document.addEventListener("click", event => {
            for (const picker of panel.querySelectorAll(".soy-filter-picker[open]")) {
                if (!picker.contains(event.target)) picker.open = false;
            }
        });
        panel.addEventListener("focusout", event => {
            const picker = event.target.closest(".soy-filter-picker[open]");
            if (picker && event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
        });
        panel.addEventListener("keydown", event => {
            const picker = event.target.closest(".soy-filter-picker[open]");
            if (event.key === "Escape" && picker) {
                event.preventDefault();
                event.stopPropagation();
                picker.open = false;
                picker.querySelector("summary").focus();
            }
        });
    }
}
