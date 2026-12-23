const { chromium } = require('playwright')
const path = require('node:path'),
  crypto = require('node:crypto'),
  assert = require('node:assert/strict')
;(async () => {
  const dir = path.resolve(__dirname, 'extension')
  // Chromium derives an unpacked extension's ID from its absolute path.
  const id = crypto
    .createHash('sha256')
    .update(Buffer.from(dir, process.platform === 'win32' ? 'utf16le' : 'utf8'))
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)))
  const ctx = await chromium.launchPersistentContext('', {
    executablePath: require('node:fs').realpathSync.native(
      process.env.CHROMIUM_PATH || chromium.executablePath(),
    ),
    locale: 'en-US',
    headless: true,
    args: [
      '--headless=new',
      '--enable-unsafe-extension-debugging',
      '--disable-extensions-except=' + dir,
      '--load-extension=' + dir,
    ],
  })
  try {
    const source = await ctx.newPage()
    await source.route('https://example.org/', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<title>Origen</title>',
      }),
    )
    await source.goto('https://example.org/')
    const browserSession = await ctx.browser().newBrowserCDPSession()
    const { targetInfos } = await browserSession.send('Target.getTargets', {
      filter: [{ type: 'tab' }],
    })
    const { targetId } = targetInfos.find((t) => t.url === source.url())
    const trigger = () =>
      browserSession.send('Extensions.triggerAction', { id, targetId })

    // A fresh profile registers the extension asynchronously on first launch.
    const worker =
      ctx
        .serviceWorkers()
        .find((w) => w.url().startsWith('chrome-extension://' + id + '/')) ||
      (await ctx.waitForEvent('serviceworker', { timeout: 5000 }))
    await worker.evaluate(() =>
      self.registration.active
        ? true
        : new Promise((resolve) =>
            self.addEventListener('activate', () => resolve(true), {
              once: true,
            }),
          ),
    )
    assert.equal(
      await worker.evaluate(() => chrome.action.onClicked.hasListeners()),
      true,
    )
    const [p] = await Promise.all([
      ctx.waitForEvent('page', { timeout: 5000 }),
      trigger(),
    ])
    await p.waitForURL('chrome-extension://' + id + '/index.html#*', {
      timeout: 5000,
    })
    assert.equal(await p.evaluate(() => document.visibilityState), 'visible')
    p.setDefaultTimeout(3500)
    const errors = []
    p.on('pageerror', (err) => errors.push(err.message))
    await p.setViewportSize({ width: 1040, height: 650 })
    const click = (s) => p.locator(s).first().click()
    const btn = (name) =>
      p.getByRole('button', { name, exact: true }).first().click()
    const wait = async (s) => p.locator(s).first().waitFor()
    await wait('#views button')
    assert.equal(await p.locator('#language').inputValue(), 'en')
    const scheme = () =>
      p.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
    await p.emulateMedia({ colorScheme: 'dark' })
    await p.waitForSelector('html.dark')
    assert.equal(await scheme(), 'dark')
    await p.selectOption('#theme', 'light')
    assert.equal(await scheme(), 'light')
    await p.selectOption('#language', 'es')
    await wait('text=Todos')
    await click('#add')
    await btn('Añadir marcador')
    assert.equal(
      await p.locator('#fields input').first().inputValue(),
      'Origen',
    )
    assert.equal(
      await p.locator('#fields input').last().inputValue(),
      source.url(),
    )
    await btn('Cancelar')
    await p.evaluate(async () => {
      const api = chrome.bookmarks
      const [root] = await api.getTree()
      const parentId = root.children[0].id
      for (const [title, sites] of Object.entries({
        Diseño: ['Figma', 'Dribbble', 'Behance'],
        Desarrollo: ['GitHub', 'Stack Overflow', 'MDN Web Docs'],
        Inspiración: ['Pinterest', 'Unsplash', 'Awwwards'],
        Lectura: ['Medium', 'GitHub'],
      })) {
        const f = await api.create({ parentId, title })
        for (const site of sites)
          await api.create({
            parentId: f.id,
            title: site,
            url: 'https://' + site.replaceAll(' ', '').toLowerCase() + '.com',
          })
      }
    })
    await wait('.row')
    await p.mouse.move(0, 0)
    await p.waitForTimeout(300)
    if (process.env.PREVIEW) await p.screenshot({ path: 'preview.png' })
    assert.equal(await p.locator('#count').textContent(), '11')

    await p.emulateMedia({ colorScheme: 'light' })
    await p.selectOption('#theme', 'dark')
    await p.selectOption('#language', 'en')
    await p.reload()
    await wait('#views button')
    assert.equal(await scheme(), 'dark')
    assert.equal(await p.locator('html').getAttribute('lang'), 'en')
    assert.equal(await p.locator('#title').innerText(), 'All')
    assert.equal(await p.locator('#select').innerText(), 'Select')
    if (process.env.PREVIEW) await p.screenshot({ path: 'preview-dark.png' })
    await btn('Options for Figma')
    await btn('Delete')
    assert.equal(
      await p.locator('#caption').textContent(),
      'Delete 1 bookmark?',
    )
    await btn('Cancel')
    await btn('Add')
    await btn('Create folder')
    await click('#submit')
    assert.equal(
      await p.locator('#fields input').evaluate((el) => el.validationMessage),
      'Enter a name.',
    )
    assert.equal(await p.locator('#submit').textContent(), 'Create')
    await btn('Cancel')
    await p.selectOption('#language', 'es')
    await wait('text=Todos')
    await click('#views button:last-child')
    assert.equal(await p.locator('.row').count(), 2)
    await click('#newFolder')
    const fill = (value, i = 0) => p.locator('#fields input').nth(i).fill(value)
    const save = async () => {
      await click('#submit')
      await p.locator('dialog').waitFor({ state: 'hidden' })
    }
    await fill('Música')
    await save()
    await click('#add')
    await btn('Añadir marcador')
    await fill('Prueba')
    await fill('example.org', 1)
    await save()
    await btn('Opciones de Prueba')
    await btn('Editar')
    await fill('Prueba editada')
    await save()
    await btn('Opciones de Prueba editada')
    await btn('Mover a…')
    await p
      .locator('#fields select')
      .selectOption({ label: 'Bookmarks bar / Lectura' })
    await save()
    await p.locator('#query').fill('prueba editada')
    assert.equal(await p.locator('.bottom').first().innerText(), 'Lectura')
    await p.locator('#query').fill('lectura')
    await btn('Opciones de Lectura')
    await btn('Eliminar')
    assert.match(
      await p.locator('#caption').textContent(),
      /3 marcadores y 1 carpeta/,
    )
    await btn('Cancelar')
    await btn('Opciones de Lectura')
    await btn('Eliminar')
    await save()
    await btn('Deshacer')
    await wait('text=Restaurado')
    await click('#views button:first-child')
    await click('#list')
    await click('#select')
    await click('.open')
    await p.locator('.open').nth(1).click()
    await btn('Mover')
    await p
      .locator('#fields select')
      .selectOption({ label: 'Bookmarks bar / Música' })
    await save()
    assert.equal(await p.locator('.row').count(), 2)
    await click('#select')
    await btn('Marcar todos')
    await btn('Eliminar')
    await save()
    await btn('Deshacer')
    await wait('text=Restaurado')
    assert.equal(await p.locator('.row').count(), 2)
    await btn('Opciones de carpeta')
    await btn('Renombrar')
    await fill('Colección')
    await save()
    await p.locator('#query').fill('coleccion')
    assert.equal(await p.locator('.row').count(), 1)
    await click('.open')
    await btn('Opciones de carpeta')
    await btn('Mover a…')
    assert.equal(
      await p
        .locator('#fields option')
        .filter({ hasText: 'Colección' })
        .count(),
      0,
    )
    await btn('Cancelar')
    await p.evaluate(async () => {
      const api = chrome.bookmarks
      const [root] = await api.getTree()
      const parentId = root.children[0].id
      for (let i = 0; i < 10; i++)
        await Promise.all(
          Array.from({ length: 100 }, (_, j) =>
            api.create({
              parentId,
              title: 'Test ' + (100 * i + j),
              url: 'https://example.org/' + (100 * i + j),
            }),
          ),
        )
    })
    await p.waitForTimeout(500)
    await click('#views button:first-child')
    assert.equal(await p.locator('.row').count(), 120)
    await btn('Mostrar más')
    assert.equal(await p.locator('.row').count(), 240)
    await p.locator('#query').fill('test 999')
    assert.equal(await p.locator('.row').count(), 1)
    assert.deepEqual(errors, [])
    console.log('OK')
  } finally {
    await ctx.close()
  }
})()
