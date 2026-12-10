import { createApp, h, markRaw, nextTick, ref, shallowReactive, Teleport } from 'vue';
import { darkTheme, dateZhCN, NConfigProvider, NRadioButton, NRadioGroup, zhCN } from 'naive-ui';
import { dialogCards } from './dialogs.js';
import { paginationControl, paginationSelector } from './pagination.js';
import { actionControl, actionSelector } from './actions.js';
import { fieldControl } from './fields.js';
import { selectControl } from './selects.js';
import { navigationControl, navigationSelector } from './navigation.js';
import { themeOverrides } from './theme.js';

const selector = ['input:not([type=hidden])', 'textarea', 'select', 'details.soy-filter-picker', '.login-methods', navigationSelector, paginationSelector, actionSelector].join(',');
const sourceClass = 'soy-native-source';
const managed = new Map();
const hosts = new WeakSet();
const portals = shallowReactive(new Map());
const generated = '.soy-ui, [data-soy-runtime], .v-binder-follower-container, .n-base-select-menu, .n-date-panel';
const theme = ref(false);
let counter = 0;

function loginMethods(el, api) {
  if (!el.matches('.login-methods')) return;
  const radios = [...el.querySelectorAll('input[type=radio]')];
  if (!radios.length) return;
  api.host.classList.add('soy-login-methods');
  return { render: () => h(NRadioGroup, {
    value: radios.find(radio => radio.checked)?.id,
    'aria-label': el.querySelector('legend')?.textContent,
    'onUpdate:value': id => radios.find(radio => radio.id === id)?.click(),
  }, () => radios.map(radio => h(NRadioButton, { value: radio.id, disabled: radio.disabled },
    () => radio.closest('label').textContent.trim()))) };
}

function accessibleAttrs(el) {
  const attrs = {};
  for (const attr of el.attributes) {
    if (attr.name.startsWith('aria-') || ['title', 'tabindex', 'lang', 'dir'].includes(attr.name)) attrs[attr.name] = attr.value;
  }
  if (!attrs['aria-labelledby'] && !attrs['aria-label']) {
    const label = el.labels?.[0] || el.closest('label');
    if (label) {
      // Visible component text (e.g. a selected option) is not the field label.
      const clone = label.cloneNode(true);
      clone.querySelectorAll('.soy-ui, input, select, textarea, button, kbd, svg, datalist').forEach(node => node.remove());
      if (clone.textContent.trim()) attrs['aria-label'] = clone.textContent.trim();
    }
  }
  if (el.required) attrs['aria-required'] = 'true';
  return attrs;
}

function refresh(entry) {
  entry.adapter.sync?.();
  entry.host.hidden = entry.el.hidden || entry.el.style.display === 'none';
  entry.revision.value++;
}

function focusable(entry) {
  return entry.host.querySelector('input:not([type=hidden]),textarea,button:not(:disabled),a[href],[tabindex]');
}

function install(el) {
  if (managed.has(el) || !el.isConnected || el.closest(generated + ', .empty-form, template') ||
      el.parentElement?.closest('.' + sourceClass)) return;
  // Fragments copied by business dialogs may contain decoration from the original list.
  if (el.classList.contains(sourceClass)) {
    if (el.previousElementSibling?.matches('.soy-ui')) el.previousElementSibling.remove();
    el.classList.remove(sourceClass);
  }
  const host = document.createElement('span');
  host.className = 'soy-ui';
  const revision = ref(0);
  const api = {
    host, revision,
    attrs: () => accessibleAttrs(el),
    popupTarget: () => el.closest('dialog') || document.body,
    notify: type => el.dispatchEvent(new Event(type, { bubbles: true })),
  };
  const adapter = paginationControl(el, api) || navigationControl(el, api) || loginMethods(el, api) || selectControl(el, api) || fieldControl(el, api) || actionControl(el, api);
  if (!adapter) return;
  const entry = markRaw({ el, host, revision, adapter, key: ++counter, methods: new Map() });
  host.dataset.soyUi = '';
  host.hidden = el.hidden || el.style.display === 'none';
  hosts.add(host);
  el.before(host);
  managed.set(el, entry);
  portals.set(entry.key, entry);
  el.classList.add(sourceClass);
  for (const name of ['focus', 'select']) {
    if (typeof el[name] !== 'function') continue;
    entry.methods.set(name, Object.getOwnPropertyDescriptor(el, name));
    el[name] = (...args) => {
      refresh(entry);
      if (adapter[name]) adapter[name](...args);
      else focusable(entry)?.[name]?.(...args);
    };
  }
}

function release(entry) {
  portals.delete(entry.key);
  managed.delete(entry.el);
  entry.adapter.dispose?.();
  entry.el.classList.remove(sourceClass);
  for (const [name, descriptor] of entry.methods) {
    if (descriptor) Object.defineProperty(entry.el, name, descriptor);
    else delete entry.el[name];
  }
  entry.host.remove();
}

function scan(root) {
  if (!(root instanceof Element)) return;
  if (root.matches('[data-soy-ui]') && !hosts.has(root)) { root.remove(); return; }
  if (root.closest(generated)) return;
  for (const host of root.querySelectorAll('[data-soy-ui]')) if (!hosts.has(host)) host.remove();
  if (root.matches(selector)) install(root);
  root.querySelectorAll(selector).forEach(install);
}

const Control = {
  props: ['entry'],
  setup(props) {
    return () => {
      // Source state can change through native Django scripts, not just Vue events.
      void props.entry.revision.value;
      return props.entry.adapter.render();
    };
  },
};

function start() {
  const body = document.body;
  if (!body?.classList.contains('soy-admin')) return;
  const root = document.createElement('div');
  root.dataset.soyRuntime = '';
  body.append(root);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  function updateTheme() {
    const mode = document.documentElement.dataset.theme;
    theme.value = mode === 'dark' || ((!mode || mode === 'auto') && media.matches);
  }
  updateTheme();
  media.addEventListener('change', updateTheme);
  new MutationObserver(updateTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const chinese = document.documentElement.lang.toLowerCase().startsWith('zh');
  const renderDialogs = dialogCards(body);
  createApp({ render: () => h(NConfigProvider, {
    abstract: true, theme: theme.value ? darkTheme : null, themeOverrides,
    locale: chinese ? zhCN : undefined, dateLocale: chinese ? dateZhCN : undefined,
  }, () => [...renderDialogs(), ...Array.from(portals.values(), entry =>
    h(Teleport, { key: entry.key, to: entry.host }, [h(Control, { entry })]))]) }).mount(root);

  // Hiding Django's focused field during enhancement can send focus back to body.
  const initialField = document.activeElement === body
    ? body.querySelector('#login-form [autofocus]')
    : document.activeElement;
  scan(body);
  if (managed.has(initialField)) {
    nextTick(() => {
      if (document.activeElement === body || document.activeElement === initialField) initialField.focus();
    });
  }
  const observer = new MutationObserver(records => {
    const added = new Set();
    const dirty = new Set();
    let moved = false;
    for (const record of records) {
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      if (!target || target.closest(generated)) continue;
      const source = target.closest('.' + sourceClass);
      if (source) {
        if (managed.has(source)) dirty.add(managed.get(source));
      } else if (record.type === 'childList') {
        moved ||= record.removedNodes.length > 0;
        record.addedNodes.forEach(node => { if (node.nodeType === 1) added.add(node); });
      } else if (record.type === 'attributes' && record.attributeName === 'disabled' && target.matches('fieldset')) {
        for (const [el, entry] of managed) if (target.contains(el)) dirty.add(entry);
      } else if (record.type === 'attributes' && target.matches(selector)) {
        added.add(target);
      }
    }
    if (moved) {
      for (const entry of managed.values()) {
        if (!entry.el.isConnected) release(entry);
        else if (entry.host.nextElementSibling !== entry.el) entry.el.before(entry.host);
      }
    }
    added.forEach(scan);
    dirty.forEach(refresh);
  });
  observer.observe(body, { subtree: true, childList: true, attributes: true, characterData: true });
  function onNative(event) {
    const source = event.target.closest?.('.' + sourceClass);
    const entry = managed.get(source);
    if (entry) {
      if (entry.validation && source.validity.valid) { entry.validation.remove(); entry.validation = null; }
      refresh(entry);
    }
  }
  for (const type of ['input', 'change']) document.addEventListener(type, onNative, true);
  document.addEventListener('reset', event => setTimeout(() => {
    for (const [el, entry] of managed) if (el.form === event.target) refresh(entry);
  }, 0));
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.target.closest(generated)) return;
    const label = event.target.closest('label');
    const entry = managed.get(label?.control);
    if (entry && !['checkbox','radio','file'].includes(entry.el.type)) entry.el.focus();
  });
  document.addEventListener('invalid', event => {
    const entry = managed.get(event.target);
    if (!entry) return;
    event.preventDefault();
    if (!entry.validation) {
      entry.validation = document.createElement('small');
      entry.validation.className = 'soy-validation';
      entry.validation.setAttribute('role','alert');
      entry.host.append(entry.validation);
    }
    entry.validation.textContent = entry.el.validationMessage;
    if (entry.el.form?.querySelector(':invalid') === entry.el) entry.el.focus();
  }, true);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
else start();
