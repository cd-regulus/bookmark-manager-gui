// Keep the source URL and title out of the manager's address and history.
chrome.action.onClicked.addListener((tab) => {
  const url = new URL(chrome.runtime.getURL('index.html'))
  if (Number.isInteger(tab.id)) url.hash = String(tab.id)
  chrome.tabs.create({ url: url.href, active: true, windowId: tab.windowId })
})
