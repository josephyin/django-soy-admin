import { h } from 'vue'
import { NPagination } from 'naive-ui'

export const paginationSelector = '.paginator ul, [data-soy-pagination]'

function pageLinks(el) {
  const numbered = el.matches('.paginator ul')
  const parameter = numbered ? 'p' : 'page'
  const links = new Map()
  let current = Number(el.dataset.page)
  let pages = Number(el.dataset.pages)
  let sample
  for (const link of el.querySelectorAll('a[href]')) {
    const url = new URL(link.href)
    const selected = link.getAttribute('aria-current') === 'page'
    const number = Number(numbered ? link.textContent.trim() : url.searchParams.get(parameter))
    if (!Number.isSafeInteger(number) || number < 1) return
    // Customize only standard Django page links. Host-defined paginators can
    // keep their own URL scheme and ordinary link behavior.
    if (!selected && Number(url.searchParams.get(parameter)) !== number) return
    if (selected) current = number
    else sample = link
    links.set(number, link)
  }
  if (numbered) pages = Math.max(...links.keys())
  if (!Number.isSafeInteger(current) || !Number.isSafeInteger(pages) ||
      current < 1 || current > pages || (pages > 1 && !sample)) return
  return { current, pages, links, sample, parameter }
}

export function paginationControl(el, api) {
  if (!el.matches(paginationSelector)) return
  const source = pageLinks(el)
  if (!source) return
  const { current, pages, links, sample, parameter } = source
  const chinese = document.documentElement.lang.toLowerCase().startsWith('zh')
  const pageLabel = number => chinese ? '第 ' + number + ' 页' : 'Page ' + number
  api.host.classList.add('soy-ui-pagination')

  function pageLink(number, contents, label = pageLabel(number)) {
    if (number < 1 || number > pages) return h('span', { 'aria-hidden': 'true' }, contents)
    const known = links.get(number)
    if (!known && !sample) return h('span', { 'aria-current': 'page', 'aria-label': label }, contents)
    let href = known?.getAttribute('href') ?? ''
    if (!known && sample) {
      const url = new URL(sample.href)
      url.searchParams.set(parameter, String(number))
      href = url.href
    }
    const attrs = { href, 'aria-label': label, 'aria-current': number === current ? 'page' : undefined }
    // Billing fragment navigation uses the page URL and the existing
    // delegated dialog handler, including its back-stack replacement.
    for (const name of ['data-billing-source', 'data-billing-title', 'data-billing-page', 'target', 'rel']) {
      const link = known || sample
      if (link?.hasAttribute(name)) attrs[name] = link.getAttribute(name)
    }
    return h('a', attrs, contents)
  }

  return {
    render() {
      return h(NPagination, {
        page: current, pageCount: pages, size: 'small', pageSlot: 5,
        showQuickJumpDropdown: false,
        prev: () => pageLink(current - 1, '‹', chinese ? '上一页' : 'Previous page'),
        next: () => pageLink(current + 1, '›', chinese ? '下一页' : 'Next page'),
        label: ({ type, node }) => {
          if (type === 'page') return pageLink(node, String(node))
          const target = type === 'fast-forward' ? Math.min(current + 3, pages) : Math.max(current - 3, 1)
          return pageLink(target, [node])
        },
      })
    },
  }
}
