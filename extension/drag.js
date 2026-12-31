'use strict'

// Only accept drags started by this manager, never files or links from other tabs.
const bookmarkDrag = (() => {
  let source, highlight
  function clearTarget() {
    if (highlight) delete highlight.dataset.drop
    highlight = null
  }
  function finish() {
    clearTarget()
    source?.classList.remove('dragging')
    source = null
  }
  function enable(row, node, sidebar = false) {
    row.dataset.node = node.id
    if (sidebar || folder(node) || selecting || !editable(node)) return
    row.draggable = true
    row.addEventListener('dragstart', (event) => {
      source = row
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('application/x-luma-bookmark', node.id)
      requestAnimationFrame(() => {
        if (source === row) row.classList.add('dragging')
      })
    })
    row.addEventListener('dragend', finish)
  }
  // Let the gap between cards act as an insertion point, too.
  function gapTarget(event) {
    const items = $('items')
    if (event.target !== items) return null
    const { clientX: x, clientY: y } = event
    if (layout === 'grid') {
      const gap = parseFloat(getComputedStyle(items).columnGap)
      for (const delta of [-gap / 2 - 1, gap / 2 + 1]) {
        const row = document.elementFromPoint(x + delta, y)?.closest('.row')
        if (row && row !== source && row.parentElement === items) return row
      }
    }
    const last = items.lastElementChild
    if (!last?.matches('.row')) return null
    const bounds = last.getBoundingClientRect()
    return y >= bounds.bottom ||
      (layout === 'grid' && y >= bounds.top && x >= bounds.right)
      ? last
      : null
  }
  function destination(event) {
    if (!source?.isConnected) return
    const row = event.target.closest('[data-node]') || gapTarget(event)
    if (!row || row === source) return
    const node = nodes.get(row.dataset.node)
    const from = nodes.get(source.dataset.node)
    if (!node || !from || !editable(from)) return
    const manual =
      view === from.parentId &&
      !$('query').value.trim() &&
      order === 'original' &&
      row.parentElement === $('items')
    const bounds = row.getBoundingClientRect()
    const position =
      event.clientY >= bounds.bottom
        ? 1
        : layout === 'grid'
          ? (event.clientX - bounds.left) / bounds.width
          : (event.clientY - bounds.top) / bounds.height
    if (folder(node) && (!manual || (position > 0.22 && position < 0.78))) {
      if (node.locked || node.id === from.parentId) return
      return { row, side: 'inside', parentId: node.id }
    }
    if (!manual || node.parentId !== from.parentId) return
    const after = position >= 0.5
    return {
      row,
      side: after ? 'after' : 'before',
      parentId: view,
      index: node.index + Number(after),
    }
  }
  document.addEventListener('dragover', (event) => {
    if (!source) return
    const target = destination(event)
    clearTarget()
    if (!target) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    highlight = target.row
    highlight.dataset.drop = target.side
  })
  document.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) clearTarget()
  })
  document.addEventListener('drop', async (event) => {
    if (!source) return
    event.preventDefault()
    const target = destination(event)
    const id = source.dataset.node
    finish()
    if (
      !target ||
      event.dataTransfer.getData('application/x-luma-bookmark') !== id
    )
      return
    const { parentId, index } = target
    const original = nodes.get(id)
    try {
      const [current] = await api.get(id)
      if (
        current.parentId !== original.parentId ||
        current.index !== original.index
      ) {
        await refresh()
        notice(t('dragError'))
        return
      }
      const move = { parentId }
      if (index !== undefined) {
        // Chromium counts insertion slots before the source is removed.
        if (index === current.index || index === current.index + 1) return
        move.index = index
      }
      await api.move(id, move)
      await refresh()
      notice(
        index === undefined
          ? t('dropped') + nameOf(nodes.get(parentId))
          : t('reordered'),
      )
    } catch {
      notice(t('dragError'))
    }
  })
  return { enable, finish }
})()
