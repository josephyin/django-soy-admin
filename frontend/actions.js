import { h } from 'vue'
import { NButton, NTag } from 'naive-ui'

const statusSelector = '.po-tag, .customer-status, .ops-action'
const linkSelector = [
  'a.soy-button', 'a.soy-row-action', 'a.soy-icon-button', 'a.button',
  'a[role="button"]', 'a.addlink', 'a.changelink', 'a.viewlink',
  '.object-tools a', '.submit-row a', '.paginator a',
  '#changelist-filter-extra-actions a', '.ops-switch a', '.soy-dropdown a',
].join(', ')

export const actionSelector = [
  'button', 'input[type="submit"]', 'input[type="button"]', 'input[type="reset"]',
  '[data-soy-summary-label]', statusSelector, linkSelector,
].join(', ')

// Preserve server-rendered icon and caption markup without duplicating IDs,
// event handlers, form fields or interactive descendants in the document.
const captionTags = new Set(['span', 'kbd', 'small', 'strong', 'em', 'b', 'i',
  'img', 'svg', 'use', 'path', 'circle', 'title'])
const captionAttributes = ['class', 'aria-hidden', 'alt', 'src', 'width', 'height',
  'viewBox', 'fill', 'stroke', 'd', 'r', 'cx', 'cy', 'href', 'xlink:href', 'focusable']

function captionNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (node.nodeType !== Node.ELEMENT_NODE) return null
  if (!captionTags.has(node.localName)) return node.textContent
  const props = {}
  for (const name of captionAttributes) {
    if (node.hasAttribute(name)) props[name] = node.getAttribute(name)
  }
  return h(node.localName, props, Array.from(node.childNodes, captionNode))
}

function caption(el) {
  if (el.tagName === 'INPUT') return el.value
  if (el.classList.contains('theme-toggle')) {
    const mode = document.documentElement.dataset.theme || 'auto'
    return [...el.children].filter(child =>
      child.classList.contains('theme-label-when-' + mode) ||
      child.classList.contains('theme-icon-when-' + mode)
    ).map(captionNode)
  }
  return Array.from(el.childNodes, captionNode)
}

function tagType(el) {
  const accountTypes = { ACTIVE: 'success', DISABLED: 'error', WAITLISTED: 'warning' }
  return accountTypes[el.dataset.status] ||
    ['success', 'warning', 'error', 'info'].find(type => el.classList.contains(type)) ||
    'default'
}

function buttonType(el) {
  if (el.matches('.operation-error, .deletelink, .delete-confirmation input[type=submit]')) return 'error'
  if (el.matches('.default, .soy-button--primary, .operation-primary, .addlink, .login-submit, #changelist-search input[type=submit], [aria-current]')) return 'primary'
  return 'default'
}

function linkProps(el) {
  const props = {}
  for (const name of ['href', 'target', 'download', 'rel', 'referrerpolicy', 'hreflang', 'ping']) {
    if (el.hasAttribute(name)) props[name] = el.getAttribute(name)
  }
  return props
}

export function actionControl(el, api) {
  if (!el.matches(actionSelector)) return
  // Django's SelectFilter, calendar, popup widgets and the sidebar's modal
  // backdrop manage their own focus, position and interaction targets.
  if (el.closest('.selector, .calendarbox, .clockbox, .related-widget-wrapper-link, .related-lookup, [data-popup-opener]') ||
      el.matches('.soy-overlay, [data-popup]')) return

  if (el.matches(statusSelector)) {
    return { render() {
      api.revision.value
      return h(NTag, { ...api.attrs(), type: tagType(el), size: 'small', round: true },
        { default: () => el.textContent })
    } }
  }

  const summary = el.hasAttribute('data-soy-summary-label') ? el.closest('summary') : null
  const anchor = el.tagName === 'A'
  const themeSwitch = el.classList.contains('theme-toggle')
  const owner = summary || el
  const isIcon = el.matches('.soy-icon-button, .theme-toggle, .soy-page-tab button, .customer-dialog-close')
  const isLogin = el.matches('.login-submit, .login-send')
  const compact = el.closest('td, .paginator, .soy-tabs, .soy-topbar, .ops-switch, #changelist-filter-extra-actions')
  api.host.classList.add('soy-ui-action')
  if (el.id) api.host.dataset.actionId = el.id
  for (const name of ['login-submit', 'login-send', 'soy-menu-toggle', 'soy-rail-close', 'customer-full-link', 'theme-toggle']) {
    if (el.classList.contains(name)) api.host.classList.add('soy-ui-' + name)
  }

  const themeObserver = themeSwitch && new MutationObserver(() => { api.revision.value++ })
  if (themeObserver) themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  function activate(event) {
    if (event.defaultPrevented) return
    // The actual href on the visible anchor gives the browser its normal
    // middle-click, context menu, modifier and new-tab behavior.
    if (anchor && (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return
    event.preventDefault()
    event.stopPropagation()
    if (!el.matches(':disabled') && !el.closest('[inert]')) el.click()
  }

  return {
    dispose() { if (themeObserver) themeObserver.disconnect() },
    render() {
      api.revision.value
      const attrs = summary ? {} : api.attrs()
      const size = isLogin ? 'large' : compact ? 'small' : 'medium'
      return h(NButton, {
        ...attrs, ...(anchor ? linkProps(el) : {}),
        tag: summary ? 'span' : anchor ? 'a' : 'button',
        attrType: anchor || summary ? null : 'button',
        nativeFocusBehavior: true,
        type: buttonType(owner), size, disabled: el.matches(':disabled'),
        text: !!el.closest('thead th'),
        quaternary: isIcon || !!el.closest('.soy-dropdown'),
        circle: isIcon && el.id !== 'soy-search-open',
        block: el.classList.contains('login-submit'), round: el.classList.contains('login-submit'),
        // Native summary supplies focus, keyboard activation and open state.
        tabindex: summary ? null : attrs.tabindex,
        onClick: summary ? undefined : activate,
      }, { default: () => caption(el) })
    },
  }
}
