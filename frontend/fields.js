import { cloneVNode, h } from 'vue';
import { NButton, NCheckbox, NDatePicker, NInput, NInputNumber, NRadio, NTimePicker, NUpload } from 'naive-ui';

function fieldAttrs(el, api) {
    const attrs = api.attrs();
    for (const name of ['autocomplete', 'inputmode', 'pattern', 'spellcheck', 'autocapitalize',
        'enterkeyhint', 'dir', 'lang', 'multiple', 'min', 'max', 'step', 'form']) {
        if (el.hasAttribute(name)) attrs[name] = el.getAttribute(name);
    }
    return attrs;
}

function status(el) {
    return el.getAttribute('aria-invalid') === 'true' ? 'error' : undefined;
}

function setValue(el, api, value, commit = false) {
    if (value !== el.value) {
        el.value = value;
        api.notify('input');
    }
    if (commit) api.notify('change');
}

function textField(el, api) {
    return {
        render() {
            return h(NInput, {
                type: el.type,
                inputProps: fieldAttrs(el, api),
                disabled: el.matches(':disabled'),
                readonly: el.readOnly,
                minlength: el.getAttribute('minlength') ?? undefined,
                maxlength: el.getAttribute('maxlength') ?? undefined,
                placeholder: el.placeholder || '',
                rows: el.rows,
                status: status(el),
                value: el.value,
                'onUpdate:value': value => setValue(el, api, value),
                onChange: value => setValue(el, api, value, true),
            });
        },
    };
}

function numberField(el, api) {
    // Django DecimalField can carry more digits than a JavaScript number.
    if (el.step === 'any' || (el.step && !Number.isInteger(Number(el.step)))) return textField(el, api);

    let committingText = false;
    function commitText() {
        committingText = true;
        queueMicrotask(() => { committingText = false; });
    }

    return {
        render() {
            return h(NInputNumber, {
                inputProps: { ...fieldAttrs(el, api), type: 'number' },
                disabled: el.matches(':disabled'),
                readonly: el.readOnly,
                placeholder: el.placeholder || '',
                status: status(el),
                value: el.value === '' ? null : el.valueAsNumber,
                min: el.min || undefined,
                max: el.max || undefined,
                step: el.step || 1,
                // Preserve what the operator typed, including leading zeros and invalid bounds.
                format: () => el.value,
                updateValueOnInput: false,
                onInputCapture: e => setValue(el, api, e.target.value),
                onChangeCapture: e => setValue(el, api, e.target.value, true),
                onBlurCapture: commitText,
                onKeydownCapture: e => { if (e.key === 'Enter') commitText(); },
                'onUpdate:value': value => {
                    if (!committingText && Number.isSafeInteger(value) && value !== el.valueAsNumber) {
                        setValue(el, api, String(value), true);
                    }
                },
            });
        },
    };
}

// These components put the focusable input inside their root and lack an inputProps prop.
function inputAttributes(api, readAttrs = api.attrs) {
    let previous = {};
    function apply(vnode) {
        const input = vnode.el.querySelector('input');
        if (!input) return;
        const attrs = readAttrs();
        for (const key of Object.keys(previous)) {
            if (attrs[key] == null) input.removeAttribute(key);
        }
        for (const [key, value] of Object.entries(attrs)) {
            if (value != null && input.getAttribute(key) !== String(value)) input.setAttribute(key, value);
        }
        previous = attrs;
    }
    return { onVnodeMounted: apply, onVnodeUpdated: apply };
}

function dateField(el, api) {
    const isDate = el.type === 'date';
    const inputAttrs = inputAttributes(api);
    return {
        render() {
            if (el.readOnly) return textField(el, api).render();
            const timestamp = el.value ? new Date(isDate ? el.value + 'T12:00' : el.value).getTime() : null;
            if (timestamp !== null && !Number.isFinite(timestamp)) return textField(el, api).render();
            const hasFraction = el.value.includes('.') || (el.step && Number(el.step) < 1);
            const hasSeconds = el.step === 'any' || (el.step && Number(el.step) % 60 !== 0) ||
                el.value.split(':').length > 2;
            const timeFormat = hasFraction ? 'HH:mm:ss.SSS' : hasSeconds ? 'HH:mm:ss' : 'HH:mm';
            return h(NDatePicker, {
                ...inputAttrs,
                type: isDate ? 'date' : 'datetime',
                value: timestamp,
                format: isDate ? 'yyyy-MM-dd' : 'yyyy-MM-dd ' + timeFormat,
                valueFormat: isDate ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'" + timeFormat,
                timePickerFormat: hasSeconds || hasFraction ? 'HH:mm:ss' : 'HH:mm',
                to: api.popupTarget(),
                clearable: true,
                disabled: el.matches(':disabled'),
                status: status(el),
                placeholder: el.getAttribute('placeholder') || undefined,
                isDateDisabled: timestamp => {
                    const day = new Date(timestamp);
                    const key = [String(day.getFullYear()).padStart(4, '0'), String(day.getMonth() + 1).padStart(2, '0'),
                        String(day.getDate()).padStart(2, '0')].join('-');
                    return (el.min && key < el.min.split('T')[0]) || (el.max && key > el.max.split('T')[0]);
                },
                'onUpdate:formattedValue': value => setValue(el, api, value ?? '', true),
            });
        },
    };
}

function djangoPicker(el, api) {
    const time = el.type === 'time' || el.classList.contains('vTimeField');
    const nativeTime = el.type === 'time';
    const sourceFormat = nativeTime ? null : window.get_format?.(time ? 'TIME_INPUT_FORMATS' : 'DATE_INPUT_FORMATS')?.[0];
    const formats = { '%Y-%m-%d': 'yyyy-MM-dd', '%Y/%m/%d': 'yyyy/MM/dd',
        '%H:%M': 'HH:mm', '%H:%M:%S': 'HH:mm:ss' };
    let format = formats[sourceFormat];
    if (nativeTime) {
        const seconds = el.value.split(':').length > 2 || el.step === 'any' || (el.step && Number(el.step) % 60 !== 0);
        format = el.value.includes('.') || (el.step && Number(el.step) < 1) ? 'HH:mm:ss.SSS' : seconds ? 'HH:mm:ss' : 'HH:mm';
    }
    // Django allows projects to define their own input formats and microsecond precision.
    if (!format) return textField(el, api);
    const pattern = time ? /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/ :
        (format.includes('/') ? /^(\d{4})\/(\d{2})\/(\d{2})$/ : /^(\d{4})-(\d{2})-(\d{2})$/);
    function timestamp(raw) {
        if (!raw) return null;
        const parts = raw.match(pattern);
        if (!parts) return NaN;
        const a = Number(parts[1]), b = Number(parts[2]), c = Number(parts[3] || 0);
        if (time) {
            if (a > 23 || b > 59 || c > 59 ||
                (!nativeTime && (raw.length !== format.length))) return NaN;
            return new Date(2000, 0, 1, a, b, c, Number((parts[4] || '').padEnd(3, '0'))).getTime();
        }
        const date = new Date(2000, 0, 1, 12);
        date.setFullYear(a, b - 1, c);
        return date.getMonth() === b - 1 && date.getDate() === c ? date.getTime() : NaN;
    }

    const inputAttrs = inputAttributes(api);
    const fallback = textField(el, api);
    let editing = false;
    let plain = false;
    let typing = false;
    let lastValue = null;
    function finish() {
        editing = false;
        api.revision.value++;
    }
    return {
        render() {
            const value = timestamp(el.value);
            if (!editing) plain = Number.isNaN(value) || el.readOnly;
            if (plain) return cloneVNode(fallback.render(), { onFocus: () => { editing = true; }, onBlur: finish });
            if (!Number.isNaN(value)) lastValue = value;
            return h(time ? NTimePicker : NDatePicker, {
                ...inputAttrs, format, valueFormat: format, value: lastValue,
                to: api.popupTarget(), clearable: true, disabled: el.matches(':disabled'), status: status(el),
                onFocus: () => { editing = true; },
                onBlur: finish,
                onInputCapture: event => {
                    // Preserve invalid bound values for Django to validate and redisplay.
                    editing = true;
                    typing = true;
                    setValue(el, api, event.target.value);
                    queueMicrotask(() => { typing = false; });
                },
                onChangeCapture: () => api.notify('change'),
                'onUpdate:formattedValue': value => {
                    if (!typing) setValue(el, api, value ?? '', true);
                },
            });
        },
    };
}

const checkableFields = new Map();
function radioGroup(el) {
    if (!el.name) return [el];
    return Array.from(el.ownerDocument.getElementsByName(el.name))
        .filter(input => input.type === 'radio' && input.form === el.form && !input.matches(':disabled'));
}

function checkableField(el, api) {
    const radio = el.type === 'radio';
    const bulk = el.matches('#action-toggle, .action-select');
    checkableFields.set(el, api);
    function refreshPeers() {
        // Django's action toolbar changes the checked property of many rows in one event.
        const group = radio ? radioGroup(el) : el.form?.querySelectorAll('#action-toggle, .action-select') || [];
        for (const peer of group) {
            const adapter = checkableFields.get(peer);
            if (adapter) adapter.revision.value++;
        }
    }
    function change() { queueMicrotask(refreshPeers); }
    const clear = bulk && el.form?.querySelector('.actions .clear a');
    if (radio || bulk) el.addEventListener('change', change);
    if (clear && el.id === 'action-toggle') clear.addEventListener('click', change);
    const radioAttrs = inputAttributes(api, () => {
        const group = radioGroup(el);
        return { ...api.attrs(), tabindex: (group.find(input => input.checked) || group[0]) === el ? 0 : -1 };
    });

    function navigate(event) {
        if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const group = radioGroup(el);
        if (group.length < 2) return;
        event.preventDefault();
        const delta = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1;
        const next = group[(group.indexOf(el) + delta + group.length) % group.length];
        next.click();
        next.focus();
    }

    return {
        render() {
            if (radio) return h(NRadio, {
                ...radioAttrs, checked: el.checked, value: el.value, disabled: el.matches(':disabled'),
                onKeydown: navigate,
                'onUpdate:checked': () => { if (!el.checked) el.click(); },
            });
            return h(NCheckbox, {
                ...api.attrs(), checked: el.checked, indeterminate: el.indeterminate, disabled: el.matches(':disabled'),
                'onUpdate:checked': (_, event) => {
                    // A wrapping Django label would activate its source a second time.
                    event.preventDefault();
                    el.click();
                },
            });
        },
        focus() { api.host.querySelector(radio ? 'input' : '[role=checkbox]')?.focus(); },
        dispose() {
            checkableFields.delete(el);
            el.removeEventListener('change', change);
            if (clear && el.id === 'action-toggle') clear.removeEventListener('click', change);
        },
    };
}

function fileField(el, api) {
    if (!Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files')?.set ||
        typeof DataTransfer !== 'function') return;
    const chinese = /^zh\b/i.test(document.documentElement.lang);
    return {
        render() {
            const attrs = api.attrs();
            const files = Array.from(el.files, (file, index) => ({
                id: String(index), name: file.name, status: 'finished', file,
            }));
            return h(NUpload, {
                accept: el.accept,
                multiple: el.multiple,
                directory: el.hasAttribute('webkitdirectory'),
                disabled: el.matches(':disabled'),
                defaultUpload: false,
                fileList: files,
                inputProps: { capture: el.getAttribute('capture') ?? undefined },
                // Keep a native FileList for multipart forms and the host's presigned-upload script.
                onChangeCapture: event => {
                    if (event.target.type !== 'file') return;
                    // NUpload immediately clears its picker after selection. Copy first since
                    // Chromium mutates the original live FileList when that input is cleared.
                    const selected = new DataTransfer();
                    for (const file of event.target.files) selected.items.add(file);
                    el.files = selected.files;
                    api.notify('input');
                    api.notify('change');
                },
                onBeforeUpload: () => false,
                onRemove: ({ file }) => {
                    const remaining = new DataTransfer();
                    for (const item of el.files) if (item !== file.file) remaining.items.add(item);
                    el.files = remaining.files;
                    api.notify('input');
                    api.notify('change');
                    return false;
                },
            }, { default: () => h(NButton, { ...attrs, disabled: el.matches(':disabled') },
                { default: () => chinese ? '选择文件' : 'Choose file' }) });
        },
        focus() { api.host.querySelector('button')?.focus(); },
    };
}

export function fieldControl(el, api) {
    if (!el.matches('input, textarea') || el.hasAttribute('list') ||
        el.closest('.selector, .select2-container, .login-methods, .empty-form')) return;
    let factory;
    let kind = el.type;
    if (kind === 'checkbox' || kind === 'radio') factory = checkableField;
    else if (kind === 'number') factory = numberField;
    else if (kind === 'time' || el.matches('.vDateField, .vTimeField')) { kind = 'date'; factory = djangoPicker; }
    else if (kind === 'date' || kind === 'datetime-local') { kind = 'date'; factory = dateField; }
    else if (kind === 'file') factory = fileField;
    else if (['text', 'textarea', 'search', 'email', 'password', 'tel', 'url', 'month', 'week'].includes(kind)) {
        kind = kind === 'textarea' ? kind : 'text';
        factory = textField;
    }
    if (factory) {
        api.host.dataset.soyField = kind;
        return factory(el, api);
    }
}
