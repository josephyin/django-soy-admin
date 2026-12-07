import { cloneVNode, h, ref, shallowRef } from 'vue';
import { NAutoComplete, NInput, NSelect } from 'naive-ui';

let nextMenu = 0;

function selectWidget(api, readProps, fieldLabel) {
    const component = shallowRef(null);
    const open = ref(false);
    const menuId = 'soy-select-menu-' + ++nextMenu;
    let previousAttrs = {};

    // Naive UI puts the keyboard target inside the selection, not on its root.
    function nameTrigger(vnode) {
        const trigger = vnode.el.querySelector('input:not([type=button]), .n-base-selection-label, .n-base-selection-tags');
        if (!trigger) return;
        const attrs = {
            ...api.attrs(),
            ...(fieldLabel && { 'aria-label': fieldLabel }),
            role: 'combobox',
            'aria-haspopup': 'listbox',
            'aria-expanded': String(open.value),
            'aria-controls': menuId,
        };
        for (const key of Object.keys(previousAttrs)) {
            if (!(key in attrs)) trigger.removeAttribute(key);
        }
        for (const [key, value] of Object.entries(attrs)) {
            if (value != null && trigger.getAttribute(key) !== String(value)) trigger.setAttribute(key, value);
        }
        previousAttrs = attrs;
    }

    const focus = () => component.value?.focus();
    return {
        focus,
        render() {
            const props = readProps();
            const control = h(NSelect, {
                ...props,
                ref: component,
                to: api.popupTarget(),
                show: open.value,
                'onUpdate:show': value => { open.value = value; },
                menuProps: { id: menuId, role: 'listbox', 'aria-multiselectable': props.multiple || undefined },
                renderOption: ({ node, option, selected }) => option.type === 'group' ? node : cloneVNode(node, {
                    role: 'option', 'aria-selected': String(selected), 'aria-disabled': option.disabled || undefined,
                }),
                onVnodeMounted: nameTrigger,
                onVnodeUpdated: nameTrigger,
            });
            return fieldLabel
                ? [h('span', { class: 'soy-filter-label', onClick: focus }, fieldLabel), control]
                : control;
        },
    };
}

function nativeSelect(el, api) {
    // These widgets own their value caches, AJAX pagination, and related-object popup listeners.
    if (el.matches('.selectfilter, .selectfilterstacked, .admin-autocomplete, .select2-hidden-accessible') ||
        el.closest('.selector, .empty-form')) return;
    function nativeOption(option) {
        return { label: option.label, value: option.index, disabled: option.matches(':disabled') };
    }
    const emptyChoice = () => Array.from(el.options).find(option => option.value === '' && !option.matches(':disabled'));
    function update(value) {
        if (el.multiple) {
            const selected = new Set(value);
            for (const option of el.options) {
                if (!option.matches(':disabled')) option.selected = selected.has(option.index);
            }
        } else {
            el.selectedIndex = value ?? emptyChoice()?.index ?? -1;
        }
        api.notify('input');
        api.notify('change');
    }
    return selectWidget(api, () => ({
        // Use option indices internally so different labels with the same submitted value remain distinct.
        options: Array.from(el.children).filter(child => !child.hidden).map((child, index) => {
            if (child.tagName === 'OPTGROUP') return {
                type: 'group', key: 'group-' + index, label: child.label,
                children: [...child.children].filter(option => !option.hidden).map(nativeOption),
            };
            return child.tagName === 'OPTION' ? nativeOption(child) : null;
        }).filter(Boolean),
        value: el.multiple ? Array.from(el.selectedOptions, option => option.index)
            : (el.selectedIndex === -1 ? null : el.selectedIndex),
        multiple: el.multiple,
        clearable: el.multiple ? !el.required : el.value !== '' && Boolean(emptyChoice()),
        disabled: el.matches(':disabled'),
        filterable: el.multiple || el.options.length > 10,
        maxTagCount: el.multiple ? 3 : undefined,
        ellipsisTagPopoverProps: { to: api.popupTarget() },
        placeholder: el.dataset.placeholder,
        'onUpdate:value': update,
    }));
}

function filterSelect(el, api) {
    const title = el.querySelector('.soy-filter-label')?.textContent.trim();
    if (!title || !el.querySelector('li a[href]')) return;
    api.host.classList.add('soy-filter-control');
    return selectWidget(api, () => {
        const links = [...el.querySelectorAll('li a[href]')];
        const options = links.map((link, value) => ({ value, label: link.textContent.trim() }));
        const selected = options.filter(({ value }) => links[value].getAttribute('aria-current') === 'true');
        return {
            options,
            value: selected[0]?.value ?? null,
            renderTag: selected.length > 1 ? () => selected.map(item => item.label).join(', ') : undefined,
            placeholder: el.querySelector('[data-placeholder]')?.dataset.placeholder,
            // Stock Django filters start with their reset link (All / Any date).
            clearable: selected.length > 0 && !selected.some(option => option.value === 0),
            filterable: links.length > 10,
            'onUpdate:value': value => links[value ?? 0]?.click(),
        };
    }, title);
}

function datalistInput(el, api) {
    const input = shallowRef(null);
    const list = el.list;
    if (!list || !['search', 'text'].includes(el.type)) return;
    const menuId = 'soy-lookup-menu-' + ++nextMenu;
    const expanded = ref(false);
    const dismissed = ref(false);
    const optionsVersion = ref(0);
    const observer = new MutationObserver(() => { optionsVersion.value++; });
    observer.observe(list, { subtree: true, childList: true, characterData: true, attributes: true });
    let committed = el.value;
    let selecting = false;
    function update(value) {
        dismissed.value = false;
        el.value = value ?? '';
        api.notify('input');
        if (selecting) {
            selecting = false;
            commit();
        }
    }
    function commit() {
        if (el.value === committed) return;
        committed = el.value;
        api.notify('change');
    }
    return {
        focus: () => input.value?.focus(),
        dispose: () => observer.disconnect(),
        render() {
            optionsVersion.value;
            const pattern = el.value.toLocaleLowerCase();
            const options = [...list.options].filter(option => !option.disabled && option.value &&
                (el.dataset.lookup || (option.value + ' ' + option.label).toLocaleLowerCase().includes(pattern)))
                .map(option => ({ value: option.value, label: option.value, description: option.label }));
            return h(NAutoComplete, {
                value: el.value,
                to: api.popupTarget(),
                options,
                getShow: () => !el.readOnly && !dismissed.value,
                menuProps: {
                    id: menuId, role: 'listbox',
                    onVnodeMounted: () => { expanded.value = true; },
                    onVnodeBeforeUnmount: () => { expanded.value = false; },
                },
                // AutoComplete commits the label. Keep its stored label equal to the submitted UUID,
                // while rendering the human-readable description in the suggestion menu.
                renderLabel: option => option.description,
                renderOption: ({ node, selected }) => cloneVNode(node, { role: 'option', 'aria-selected': String(selected) }),
                'onUpdate:value': update,
                onSelect: () => { selecting = true; },
                onFocus: () => { dismissed.value = false; committed = el.value; api.notify('focus'); },
                onBlur: commit,
            }, {
                default: ({ handleInput, handleFocus, handleBlur, value }) => h(NInput, {
                    ref: input,
                    value,
                    disabled: el.matches(':disabled'),
                    readonly: el.readOnly,
                    maxlength: el.maxLength >= 0 ? el.maxLength : undefined,
                    placeholder: el.placeholder,
                    inputProps: {
                        ...api.attrs(), role: 'combobox', 'aria-autocomplete': 'list',
                        'aria-expanded': String(expanded.value), 'aria-controls': menuId,
                        onKeydown(event) {
                            if (event.key === 'Escape' && expanded.value) {
                                dismissed.value = true;
                                event.stopPropagation();
                                event.preventDefault();
                            } else if (event.key === 'ArrowDown') dismissed.value = false;
                        },
                    },
                    'onUpdate:value': handleInput,
                    onFocus: handleFocus,
                    onBlur: handleBlur,
                }),
            });
        },
    };
}

export function selectControl(el, api) {
    if (el.matches('select')) return nativeSelect(el, api);
    if (el.matches('details.soy-filter-picker')) return filterSelect(el, api);
    if (el.matches('input[list]')) return datalistInput(el, api);
}
