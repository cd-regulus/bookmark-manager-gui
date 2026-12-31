'use strict'
const $ = (id) => document.getElementById(id)
const api = chrome.bookmarks
// activeTab grants access only to the tab that launched the manager.
const sourceId = location.hash.slice(1)
const sourceTab = /^\d+$/.test(sourceId)
  ? chrome.tabs.get(Number(sourceId)).catch(() => null)
  : null
let labels, sorts, collator
function localize() {
  labels = { all: t('all'), recent: t('recent'), duplicates: t('duplicates') }
  sorts = {
    original: t('original'),
    latest: t('latest'),
    name: t('nameOrder'),
    site: t('site'),
  }
  collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' })
  document.documentElement.lang = language
  document
    .querySelectorAll('[data-text]')
    .forEach((el) => (el.textContent = t(el.dataset.text)))
  document.querySelectorAll('[data-label]').forEach((el) => {
    const label = t(el.dataset.label)
    el.setAttribute('aria-label', label)
    if (el.hasAttribute('title')) el.title = label
  })
  $('query').placeholder = t('search')
  $('select').title = t('selectMany')
  $('language').value = language
  $('theme').value = document.documentElement.dataset.theme
}
function itemCount(count) {
  return count === 1 ? t('item') : count + t('items')
}
localize()
$('language').onchange = () => {
  language = localStorage.language = $('language').value
  localize()
  refresh()
}
$('theme').onchange = () => {
  localStorage.theme = $('theme').value
  applyTheme()
}
let view = 'all',
  layout = localStorage.layout || 'grid',
  order = 'original'
let nodes,
  folders,
  links,
  duplicates,
  results,
  root,
  limit = 120,
  selecting = false
let expanded = new Set(),
  selected = new Set()
const folder = (n) => !('url' in n)
const nameOf = (n) => n.title || n.url || t('unnamed')
const editable = (n) => n.parentId !== root.id && !n.locked
const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

function element(tag, cls = '', text = '') {
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = text
  return el
}
function icon(name) {
  const i = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS(i.namespaceURI, 'use')
  use.setAttribute('href', 'icons.svg#' + name)
  i.setAttribute('aria-hidden', 'true')
  if (name === 'folder') i.classList.add('folder')
  i.append(use)
  return i
}
document
  .querySelectorAll('[data-icon]')
  .forEach((i) => i.replaceWith(icon(i.dataset.icon)))
function button(symbol, label, action, cls = '', compact = false) {
  const b = element('button', cls)
  b.type = 'button'
  if (symbol) b.append(icon(symbol))
  if (compact) {
    b.title = label
    b.setAttribute('aria-label', label)
  } else b.append(label)
  b.onclick = action
  return b
}
let timer
function notice(message, undo) {
  const toast = $('toast')
  clearTimeout(timer)
  toast.replaceChildren(message)
  toast.hidden = false
  if (undo)
    toast.append(
      button(null, t('undo'), async () => {
        toast.hidden = true
        try {
          await undo()
          await refresh()
          notice(t('restored'))
        } catch {
          notice(t('restoreError'))
        }
      }),
    )
  timer = setTimeout(() => (toast.hidden = true), undo ? 15000 : 4000)
}
function menu(anchor, options) {
  const box = $('menu')
  box.replaceChildren(
    ...options.map(([symbol, label, action, cls]) =>
      button(
        symbol,
        label,
        () => {
          box.hidePopover()
          action()
        },
        cls,
      ),
    ),
  )
  box.showPopover()
  const rect = anchor.getBoundingClientRect()
  box.style.left = Math.max(4, rect.right - box.offsetWidth) + 'px'
  box.style.top =
    Math.min(innerHeight - box.offsetHeight - 6, rect.bottom + 4) + 'px'
  box.firstChild.focus()
}
let generation = 0
async function refresh() {
  const ticket = ++generation
  const [data] = await api.getTree()
  if (ticket !== generation) return
  if (!root && data.children.length) expanded.add(data.children[0].id)
  root = data
  nodes = new Map()
  folders = []
  links = []
  const counts = new Map()
  function visit(n, parent) {
    n.locked = Boolean(n.unmodifiable || parent?.locked)
    n.path = parent ? parent.path + ' / ' + nameOf(n) : nameOf(n)
    nodes.set(n.id, n)
    if (folder(n)) {
      folders.push(n)
      n.children.forEach((child) => visit(child, n))
    } else {
      links.push(n)
      counts.set(n.url, (counts.get(n.url) || 0) + 1)
    }
  }
  root.children.forEach((n) => visit(n))
  duplicates = links
    .filter((n) => counts.get(n.url) > 1)
    .sort((a, b) => a.url.localeCompare(b.url))
  if (!labels[view] && !nodes.has(view)) view = 'all'
  selected = new Set([...selected].filter((id) => nodes.has(id)))
  render()
}
function navigate(id) {
  view = id
  $('query').value = ''
  order = 'original'
  let n = nodes.get(id)
  while (n) {
    expanded.add(n.id)
    n = nodes.get(n.parentId)
  }
  reset()
}
function reset() {
  selecting = false
  selected.clear()
  $('items').scrollTop = 0
  limit = 120
  render()
}
function sidebar() {
  $('views').replaceChildren(
    ...['all', 'recent', 'duplicates'].map((key, i) => {
      const b = button(
        ['library', 'clock-3', 'copy'][i],
        labels[key],
        () => navigate(key),
        view === key && !$('query').value ? 'active' : '',
      )
      b.append(
        element(
          'span',
          'badge',
          [links.length, Math.min(50, links.length), duplicates.length][i],
        ),
      )
      return b
    }),
  )
  const tree = $('tree')
  tree.replaceChildren()
  function branch(n, depth) {
    const row = element(
      'div',
      'branch' + (view === n.id && !$('query').value ? ' active' : ''),
    )
    row.style.paddingLeft = Math.min(depth * 12, 60) + 'px'
    const open = expanded.has(n.id)
    const children = n.children.filter(folder)
    const arrow = button(
      open ? 'chevron-down' : 'chevron-right',
      (open ? t('collapse') : t('expand')) + nameOf(n),
      () => {
        if (open) expanded.delete(n.id)
        else expanded.add(n.id)
        sidebar()
      },
      'arrow',
      true,
    )
    arrow.setAttribute('aria-expanded', open)
    if (!children.length) arrow.style.visibility = 'hidden'
    const b = button('folder', '', () => navigate(n.id))
    b.append(element('span', 'cut', nameOf(n)))
    b.title = n.path
    row.append(arrow, b)
    bookmarkDrag.enable(row, n, true)
    tree.append(row)
    if (open) children.forEach((child) => branch(child, depth + 1))
  }
  root.children.filter(folder).forEach((n) => branch(n, 0))
}
function domain(n) {
  try {
    const u = new URL(n.url)
    return u.hostname.replace(/^www\./, '') || u.protocol
  } catch {
    return n.url
  }
}
// Chromium can return a generic globe even when a site has no cached icon.
const fallback = new Image()
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 32
const ctx = canvas.getContext('2d', { willReadFrequently: true })
function pixels(img) {
  ctx.clearRect(0, 0, 32, 32)
  ctx.drawImage(img, 0, 0, 32, 32)
  return canvas.toDataURL()
}
let generic
fallback.onload = () => (generic = pixels(fallback))
fallback.src = chrome.runtime.getURL(
  '/_favicon/?size=32&pageUrl=https%3A%2F%2Fmissing.invalid%2F',
)
function tile(n) {
  const el = element('span', 'tile')
  if (folder(n)) {
    el.classList.add('folder-tile')
    el.append(icon('folder'))
  } else {
    const host = domain(n)
    const hue = Array.from(host).reduce(
      (h, c) => (h * 31 + c.charCodeAt(0)) % 360,
      0,
    )
    el.style.setProperty('--tile', `hsl(${hue} 75% var(--tile-lightness))`)
    el.style.setProperty('--tone', `hsl(${hue} 58% var(--tone-lightness))`)
    el.textContent = host.charAt(0).toUpperCase()
    const img = new Image()
    img.draggable = false
    img.alt = ''
    img.onload = () => {
      if (!generic || pixels(img) !== generic) el.replaceChildren(img)
    }
    img.src = chrome.runtime.getURL(
      '/_favicon/?size=32&pageUrl=' + encodeURIComponent(n.url),
    )
  }
  return el
}
function openLink(n) {
  if (!/^(https?|ftp|file|brave|edge|vivaldi|opera|chrome):/i.test(n.url))
    return notice(t('special'))
  chrome.tabs.create({ url: n.url }).catch(() => notice(t('openError')))
}
function rowFor(n) {
  const isFolder = folder(n),
    checked = selected.has(n.id)
  const row = element('div', 'row' + (checked ? ' selected' : ''))
  const open = button(
    null,
    '',
    () => {
      if (selecting) {
        if (checked) selected.delete(n.id)
        else selected.add(n.id)
        const next = rowFor(n)
        row.replaceWith(next)
        next.firstChild.focus({ preventScroll: true })
        bulk()
      } else if (isFolder) navigate(n.id)
      else openLink(n)
    },
    'open',
  )
  if (selecting) {
    open.setAttribute('aria-pressed', checked)
    open.disabled = !editable(n)
  }
  open.title = nameOf(n) + (isFolder ? '' : '\n' + n.url)
  const label = element('span', 'label')
  label.append(
    element('span', 'cut', nameOf(n)),
    element(
      'small',
      'cut',
      isFolder ? itemCount(n.children.length) : domain(n),
    ),
  )
  open.append(tile(n), label)
  row.append(open)
  const parent = nodes.get(n.parentId)
  if (parent && (labels[view] || $('query').value) && !selecting) {
    const path = button('folder', '', () => navigate(parent.id), 'bottom')
    path.append(element('span', 'cut', nameOf(parent)))
    path.title = parent.path
    row.append(path)
  }
  const opts = []
  if (!isFolder)
    opts.push([
      'link-2',
      t('copy'),
      async () => {
        try {
          await navigator.clipboard.writeText(n.url)
          notice(t('copied'))
        } catch {
          notice(t('copyError'))
        }
      },
    ])
  if (isFolder && !n.locked)
    opts.push(['folder-plus', t('subfolder'), () => edit(null, true, n.id)])
  if (editable(n))
    opts.push(
      ['pencil', isFolder ? t('rename') : t('edit'), () => edit(n, isFolder)],
      ['folder-input', t('moveTo'), () => move([n])],
      ['trash-2', t('delete'), () => remove([n]), 'danger'],
    )
  if (selecting) {
    const mark = element('span', 'more', checked ? '✓' : '○')
    mark.style.color = 'var(--purple)'
    mark.onclick = () => open.click()
    row.append(mark)
  } else if (opts.length) {
    const more = button(
      'ellipsis',
      t('options') + nameOf(n),
      () => menu(more, opts),
      'more',
      true,
    )
    row.append(more)
  }
  bookmarkDrag.enable(row, n)
  return row
}
function appendRows(start) {
  $('more')?.remove()
  $('items').append(...results.slice(start, limit).map(rowFor))
  if (results.length > limit) {
    const more = button(null, t('more'), () => {
      limit += 120
      appendRows(limit - 120)
    })
    more.id = 'more'
    $('items').append(more)
  }
}
function render() {
  if (!nodes) return
  bookmarkDrag.finish()
  sidebar()
  const q = normalize($('query').value.trim())
  const current = nodes.get(view)
  $('title').textContent = q ? t('results') : labels[view] || nameOf(current)
  $('title').title = current?.path || $('title').textContent
  $('folderMenu').hidden = !current || !!q || !editable(current)
  $('folderMenu').onclick = () =>
    menu($('folderMenu'), [
      ['pencil', t('rename'), () => edit(current, true)],
      ['folder-input', t('moveTo'), () => move([current])],
      ['trash-2', t('delete'), () => remove([current]), 'danger'],
    ])
  $('up').hidden = !current || !!q
  $('up').onclick = () =>
    navigate(nodes.has(current.parentId) ? current.parentId : 'all')
  results = q
    ? [...folders, ...links].filter((n) =>
        normalize(n.title + ' ' + (n.url || '')).includes(q),
      )
    : current
      ? [...current.children]
      : view === 'duplicates'
        ? [...duplicates]
        : [...links]
  const newest = (a, b) => b.dateAdded - a.dateAdded
  if (view === 'recent' && !q) results = results.sort(newest).slice(0, 50)
  if (order === 'latest') results.sort(newest)
  if (order === 'name')
    results.sort((a, b) => collator.compare(nameOf(a), nameOf(b)))
  if (order === 'site')
    results.sort((a, b) =>
      collator.compare(folder(a) ? '' : domain(a), folder(b) ? '' : domain(b)),
    )
  $('count').textContent = results.length.toLocaleString(language)
  $('items').className = layout
  for (const key of ['grid', 'list']) {
    $(key).classList.toggle('active', layout === key)
    $(key).setAttribute('aria-pressed', layout === key)
  }
  $('sort').title = t('sortBy') + sorts[order]
  $('items').replaceChildren()
  $('select').hidden = selecting || !results.some(editable)
  bulk()
  appendRows(0)
  if (!results.length) {
    const empty = element('div', 'empty')
    empty.append(
      icon(q ? 'search' : 'bookmark'),
      element(
        'h3',
        '',
        q
          ? t('noMatch')
          : view === 'duplicates'
            ? t('noDuplicates')
            : t('empty'),
      ),
    )
    if (!q && view !== 'duplicates')
      empty.append(
        button('plus', t('addBookmark'), () => edit(null, false), 'primary'),
      )
    $('items').append(empty)
  }
}
function inside(n, ids) {
  while (n) {
    if (ids.has(n.id)) return true
    n = nodes.get(n.parentId)
  }
  return false
}
function bulk() {
  const bar = $('bulk')
  bar.hidden = !selecting
  if (!selecting) return
  const chosen = [...selected]
    .map((id) => nodes.get(id))
    .filter((n) => n && editable(n) && !inside(nodes.get(n.parentId), selected))
  const all = results.filter(editable)
  const full = all.every((n) => selected.has(n.id))
  const moveBtn = button('folder-input', t('move'), () => move(chosen))
  const delBtn = button('trash-2', t('delete'), () => remove(chosen), 'danger')
  moveBtn.disabled = delBtn.disabled = !chosen.length
  bar.replaceChildren(
    button(null, full ? t('clear') : t('selectAll'), () => {
      selected = new Set(full ? [] : all.map((n) => n.id))
      render()
    }),
    element(
      'strong',
      '',
      selected.size + t(selected.size === 1 ? 'selectedOne' : 'selected'),
    ),
    element('div', 'spacer'),
    moveBtn,
    delBtn,
    button('x', t('exit'), reset, '', true),
  )
}
class FormError extends Error {}
function dialog(title, fields, submit, save, danger = false) {
  $('caption').textContent = title
  $('fields').replaceChildren(...fields)
  $('error').textContent = ''
  $('submit').textContent = submit
  $('submit').classList.toggle('danger', danger)
  $('cancel').hidden = !save
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    if (!save) return $('modal').close()
    $('submit').disabled = $('cancel').disabled = true
    try {
      await save()
      $('modal').close()
      selecting = false
      selected.clear()
      await refresh()
    } catch (err) {
      $('error').textContent =
        err instanceof FormError ? err.message : t('error')
      await refresh()
    } finally {
      $('submit').disabled = $('cancel').disabled = false
    }
  }
  $('modal').showModal()
  $('fields').querySelector('input,select')?.focus()
}
$('cancel').onclick = () => $('modal').close()
$('modal').oncancel = (e) => {
  if ($('submit').disabled) e.preventDefault()
}
function field(label, input, missing = 'required') {
  const el = element('label', '', label)
  input.oninvalid = () => {
    if (input.validity.valueMissing)
      input.setCustomValidity(
        t(input.tagName === 'SELECT' ? 'chooseFolder' : missing),
      )
  }
  input.oninput = () => input.setCustomValidity('')
  el.append(input)
  return el
}
function destination(id, except = []) {
  const select = element('select')
  const ids = new Set(except.map((n) => n.id))
  for (const n of folders) {
    if (n.locked || inside(n, ids)) continue
    select.add(new Option(n.path, n.id, false, n.id === id))
  }
  select.required = true
  return select
}
async function edit(n, isFolder, parentId = view) {
  const title = element('input')
  title.required = true
  title.placeholder = isFolder ? t('example') : t('siteName')
  const url = element('input')
  url.required = true
  url.placeholder = t('exampleURL')
  const dest = destination(parentId)
  const fields = [field(t('name'), title)]
  if (n) {
    title.value = n.title
    url.value = n.url || ''
  } else if (!isFolder && sourceTab) {
    const tab = await sourceTab
    if (/^https?:/.test(tab?.url)) {
      title.value = tab.title || tab.url
      url.value = tab.url
    }
  }
  if (!isFolder) fields.push(field(t('address'), url, 'invalid'))
  if (!n) fields.push(field(t('saveIn'), dest))
  dialog(
    isFolder
      ? n
        ? t('renameFolder')
        : t('createFolder')
      : n
        ? t('editBookmark')
        : t('addBookmark'),
    fields,
    n ? t('save') : t('create'),
    async () => {
      const data = { title: title.value.trim() }
      if (!data.title) throw new FormError(t('required'))
      if (!isFolder && (!n || n.url !== url.value)) {
        let raw = url.value.trim()
        if (!/^[a-z][\w+.-]*:\/\//i.test(raw)) raw = 'https://' + raw
        try {
          const parsed = new URL(raw)
          if (
            ![
              'https:',
              'http:',
              'brave:',
              'edge:',
              'vivaldi:',
              'opera:',
              'chrome:',
              'file:',
              'ftp:',
            ].includes(parsed.protocol)
          )
            throw Error()
          data.url = parsed.href
        } catch {
          throw new FormError(t('invalid'))
        }
      }
      if (n) await api.update(n.id, data)
      else {
        await api.create({ ...data, parentId: dest.value })
        navigate(dest.value)
      }
      notice(n ? t('saved') : isFolder ? t('created') : t('added'))
    },
  )
}
function move(items) {
  const dest = destination(items[0].parentId, items)
  dialog(
    t('moveFolder'),
    [
      items.length === 1 ? nameOf(items[0]) : itemCount(items.length),
      field(t('destination'), dest),
    ],
    t('move'),
    async () => {
      for (const n of items) {
        if (n.parentId !== dest.value)
          await api.move(n.id, { parentId: dest.value })
        selected.delete(n.id)
      }
      navigate(dest.value)
      notice(t('moved'))
    },
  )
}
function fingerprint(n) {
  return [n.id, n.parentId, n.title, n.url, n.children?.map(fingerprint)]
}
async function restore(n, parentId, index) {
  const data = { title: n.title, parentId, index }
  if (!folder(n)) data.url = n.url
  const created = await api.create(data)
  for (const child of n.children || []) await restore(child, created.id)
}
function remove(items) {
  let bookmarks = 0,
    dirs = 0
  function count(n) {
    if (folder(n)) {
      dirs++
      n.children.forEach(count)
    } else bookmarks++
  }
  items.forEach(count)
  const summary = [
    bookmarks && (bookmarks === 1 ? t('bookmark') : bookmarks + t('bookmarks')),
    dirs && (dirs === 1 ? t('folder') : dirs + t('foldersCount')),
  ]
    .filter(Boolean)
    .join(t('and'))
  const preview =
    items.slice(0, 3).map(nameOf).join(', ') + (items.length > 3 ? '…' : '')
  dialog(
    t('confirm').replace('{count}', summary),
    [element('strong', '', preview), t(dirs ? 'warningTree' : 'warning')],
    t('delete'),
    async () => {
      const removed = []
      try {
        for (const n of items) {
          const [fresh] = await api.getSubTree(n.id)
          if (
            JSON.stringify(fingerprint(n)) !==
            JSON.stringify(fingerprint(fresh))
          )
            throw new FormError(t('changed'))
          if (folder(n)) await api.removeTree(n.id)
          else await api.remove(n.id)
          removed.unshift(fresh)
          selected.delete(n.id)
        }
      } finally {
        if (removed.length)
          notice(t('removed'), async () => {
            for (const n of removed) await restore(n, n.parentId, n.index)
          })
      }
    },
    true,
  )
}
$('add').onclick = () =>
  menu($('add'), [
    ['bookmark-plus', t('addBookmark'), () => edit(null, false)],
    ['folder-plus', t('createFolder'), () => edit(null, true)],
  ])
$('newFolder').onclick = () => edit(null, true)
$('select').onclick = () => {
  selecting = true
  render()
}
$('sort').onclick = () =>
  menu(
    $('sort'),
    Object.entries(sorts).map(([key, label]) => [
      null,
      label,
      () => {
        order = key
        render()
      },
      key === order ? 'active' : '',
    ]),
  )
for (const id of ['grid', 'list'])
  $(id).onclick = () => {
    layout = localStorage.layout = id
    render()
  }
$('query').oninput = reset
document.addEventListener('keydown', (e) => {
  if ($('modal').open || $('menu').matches(':popover-open')) return
  if (e.key === '/' && e.target !== $('query')) {
    e.preventDefault()
    $('query').focus()
  }
  if (e.key === 'Escape' && selecting) reset()
})
$('help').onclick = () =>
  dialog(
    t('help'),
    [
      t('helpSearch'),
      t('helpFolders'),
      t('helpDrag'),
      t('helpRecent'),
      t('helpSelect'),
    ],
    t('ok'),
  )
let reloadTimer
for (const event of [
  api.onCreated,
  api.onRemoved,
  api.onChanged,
  api.onMoved,
  api.onChildrenReordered,
  api.onImportEnded,
]) {
  event.addListener(() => {
    clearTimeout(reloadTimer)
    reloadTimer = setTimeout(refresh, 120)
  })
}
refresh().catch(() => notice(t('loadError')))
