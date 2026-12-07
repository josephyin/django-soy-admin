import { h, ref } from 'vue';
import { NButton, NDropdown, NMenu } from 'naive-ui';

export const navigationSelector = '#soy-sidebar, details.soy-account';

function icon(element) {
  const href = element.querySelector('use')?.getAttribute('href');
  if (!href) return undefined;
  return () => h('svg', { class: 'soy-menu-glyph', 'aria-hidden': 'true', viewBox: '0 0 24 24' }, [h('use', { href })]);
}

function linkOption(el) {
  return { key: el.href, label: el.textContent.trim(), icon: icon(el), el };
}

function linkLabel(option) {
  const link = option.el;
  if (!link) return option.label;
  return h('a', {
    href: link.href, 'aria-current': link.getAttribute('aria-current'),
    onClick: event => event.stopPropagation(),
  }, option.label);
}

export function navigationControl(el, api) {
  if (el.matches('#soy-sidebar')) {
    api.host.classList.add('soy-ui-menu');
    api.host.setAttribute('role', 'navigation');
    api.host.setAttribute('aria-label', el.getAttribute('aria-label'));
    const expanded = [];
    const options = [...el.children].map((child, index) => {
      if (child.matches('a[href]')) return linkOption(child);
      const caption = child.querySelector('summary');
      if (!caption) return null;
      const key = 'group-' + index;
      if (child.open) expanded.push(key);
      return { key, label: caption.textContent.trim(), icon: icon(caption),
        children: [...child.querySelectorAll('a[href]')].map(linkOption) };
    }).filter(Boolean);
    const current = el.querySelector('[aria-current]')?.href;
    const collapsed = ref(document.body.classList.contains('soy-collapsed'));
    const observer = new MutationObserver(() => { collapsed.value = document.body.classList.contains('soy-collapsed'); });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return {
      render: () => h(NMenu, {
        options, value: current || null, defaultExpandedKeys: expanded, collapsed: collapsed.value,
        collapsedWidth: 64, collapsedIconSize: 22, indent: 18, rootIndent: 18,
        renderLabel: linkLabel,
        'onUpdate:value': (_key, option) => option.el?.click(),
      }),
      dispose: () => observer.disconnect(),
    };
  }
  if (!el.matches('details.soy-account')) return;
  const caption = el.querySelector('summary');
  const options = [...el.querySelectorAll('.soy-dropdown a, .soy-dropdown button')].map((control, key) => ({
    label: control.textContent.trim(), key, el: control,
  }));
  api.host.classList.add('soy-ui-account');
  return { render: () => h(NDropdown, {
    options, trigger: 'click', placement: 'bottom-end', to: api.popupTarget(),
    renderLabel: option => option.el.tagName === 'A' ? linkLabel(option) : option.label,
    onSelect: key => options[key].el.click(),
  }, { default: () => h(NButton, { quaternary: true, 'aria-haspopup': 'menu' }, {
    icon: icon(caption),
    default: () => h('span', { class: 'soy-account-name' }, caption.textContent.trim()),
  }) }) };
}
