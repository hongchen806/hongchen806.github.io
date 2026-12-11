/*!
 * right-menu.js — 主题化的右键菜单（适配 hexo-theme-arknights）
 * ------------------------------------------------------------
 * · 颜色 / 字体全部继承主题变量，暗色、亮色模式自动适配
 * · 结合当前上下文给出菜单项：选中文字、图片、链接、代码块
 * · 与主题的 pjax 共存：菜单挂在 <body> 上，只绑定一次事件
 * · 输入框、代码编辑器内保留浏览器原生菜单；按住 Shift 也可使用原生菜单
 * · 移动端长按 520ms 呼出
 * 由 _config.arknights.yml 的 scripts 引入（标签位于 </body> 前）
 */
(function () {
  'use strict'

  if (window.__arkRightMenuInstalled) {
    return
  }
  window.__arkRightMenuInstalled = true

  var doc = document
  var html = doc.documentElement

  var panel = null
  var bodyEl = null
  var coordEl = null
  var items = []
  var active = -1
  var opened = false

  var toastEl = null
  var toastTimer = 0

  /* ================= 基础工具 ================= */

  function trimText(text, max) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim()
    return text.length > max ? text.slice(0, max) + '…' : text
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max)
  }

  function closest(node, selector) {
    return node && node.closest ? node.closest(selector) : null
  }

  function isEditable(target) {
    return !!closest(target,
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], ' +
      '[contenteditable="plaintext-only"], .monaco-editor, .lg-container')
  }

  function rootPath() {
    var config = window.config
    if (config && typeof config.root === 'string' && config.root) {
      return config.root
    }
    return '/'
  }

  function mainEl() {
    return doc.querySelector('main')
  }

  function scrollTop() {
    var main = mainEl()
    return main ? main.scrollTop : (window.scrollY || 0)
  }

  function backTop() {
    var main = mainEl()
    if (main) {
      main.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  function openUrl(url) {
    if (!url) {
      return
    }
    try {
      window.open(url, '_blank', 'noopener')
    } catch (e) {
      window.location.href = url
    }
  }

  function themeDark() {
    return html.getAttribute('theme-mode') === 'dark'
  }

  function toggleTheme() {
    if (window.colorMode && typeof window.colorMode.change === 'function') {
      try {
        window.colorMode.change()
        return
      } catch (e) { /* 退回到手写切换 */ }
    }
    var next = themeDark() ? 'light' : 'dark'
    html.setAttribute('theme-mode', next)
    try {
      window.localStorage.setItem('theme-mode', next)
    } catch (e) { /* 隐私模式忽略 */ }
  }

  /* ================= 复制 + 提示 ================= */

  function fallbackCopy(text) {
    var area = doc.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;'
    doc.body.appendChild(area)
    area.select()
    area.setSelectionRange(0, area.value.length)
    var ok = false
    try {
      ok = doc.execCommand('copy')
    } catch (e) {
      ok = false
    }
    doc.body.removeChild(area)
    return ok
  }

  function copyText(text) {
    text = String(text == null ? '' : text)
    if (!text) {
      return Promise.resolve(false)
    }
    return new Promise(function (resolve) {
      var settled = false
      var finish = function (ok) {
        if (settled) {
          return
        }
        settled = true
        resolve(ok)
      }
      /* 剪贴板接口在部分环境里会一直挂起，超时后改用 execCommand，保证一定有反馈 */
      var timer = window.setTimeout(function () {
        finish(fallbackCopy(text))
      }, 900)
      try {
        if (!navigator.clipboard || !window.isSecureContext) {
          throw new Error('clipboard unavailable')
        }
        navigator.clipboard.writeText(text).then(function () {
          window.clearTimeout(timer)
          finish(true)
        }, function () {
          window.clearTimeout(timer)
          finish(fallbackCopy(text))
        })
      } catch (e) {
        window.clearTimeout(timer)
        finish(fallbackCopy(text))
      }
    })
  }

  function copyAction(text, okMessage) {
    return function () {
      if (!text) {
        toast('没有可复制的内容', true)
        return
      }
      copyText(text).then(function (ok) {
        toast(ok ? okMessage : '复制失败，请手动选中复制', !ok)
      })
    }
  }

  function toast(message, bad) {
    if (!toastEl) {
      toastEl = doc.createElement('div')
      toastEl.className = 'ark-rm-toast'
      toastEl.setAttribute('role', 'status')
      doc.body.appendChild(toastEl)
    }
    toastEl.textContent = message
    toastEl.classList.toggle('is-bad', !!bad)
    toastEl.classList.add('is-show')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-show')
    }, 1600)
  }

  /* ================= 面板 ================= */

  function createPanel() {
    panel = doc.createElement('div')
    panel.className = 'ark-rm'
    panel.id = 'ark-rm'
    panel.hidden = true
    panel.setAttribute('role', 'menu')
    panel.setAttribute('aria-label', '快捷菜单')

    var inner = doc.createElement('div')
    inner.className = 'ark-rm__inner'

    var head = doc.createElement('div')
    head.className = 'ark-rm__head'

    var tag = doc.createElement('span')
    tag.className = 'ark-rm__tag'
    tag.textContent = '//'

    var title = doc.createElement('span')
    title.className = 'ark-rm__title'
    title.textContent = '快捷菜单'

    coordEl = doc.createElement('span')
    coordEl.className = 'ark-rm__coord'

    head.appendChild(tag)
    head.appendChild(title)
    head.appendChild(coordEl)

    bodyEl = doc.createElement('div')
    bodyEl.className = 'ark-rm__body'

    var foot = doc.createElement('div')
    foot.className = 'ark-rm__foot'

    var hint = doc.createElement('span')
    hint.textContent = '↑↓ 选择 · Enter 确认'

    var esc = doc.createElement('span')
    esc.textContent = 'Esc 关闭'

    foot.appendChild(hint)
    foot.appendChild(esc)

    inner.appendChild(head)
    inner.appendChild(bodyEl)
    inner.appendChild(foot)
    panel.appendChild(inner)

    /* 面板内不弹原生菜单 */
    panel.addEventListener('contextmenu', function (event) {
      event.preventDefault()
    })

    doc.body.appendChild(panel)
  }

  function setActive(index) {
    if (!items.length) {
      active = -1
      return
    }
    active = (index + items.length) % items.length
    items.forEach(function (item, i) {
      item.classList.toggle('is-active', i === active)
    })
  }

  function render(groups) {
    bodyEl.textContent = ''
    items = []

    groups.forEach(function (group, groupIndex) {
      if (groupIndex > 0) {
        var sep = doc.createElement('div')
        sep.className = 'ark-rm__sep'
        sep.setAttribute('role', 'separator')
        bodyEl.appendChild(sep)
      }

      if (group.title) {
        var cap = doc.createElement('div')
        cap.className = 'ark-rm__cap'
        cap.textContent = group.title
        bodyEl.appendChild(cap)
      }

      group.items.forEach(function (entry) {
        var button = doc.createElement('button')
        button.type = 'button'
        button.className = 'ark-rm__item'
        button.setAttribute('role', 'menuitem')
        button.tabIndex = -1

        var icon = doc.createElement('i')
        icon.className = 'ark-rm__icon ' + (entry.icon || 'fa fa-angle-right')
        icon.setAttribute('aria-hidden', 'true')

        var label = doc.createElement('span')
        label.className = 'ark-rm__label'
        label.textContent = entry.label

        button.appendChild(icon)
        button.appendChild(label)

        button.addEventListener('click', function (event) {
          event.preventDefault()
          event.stopPropagation()
          close()
          if (typeof entry.run === 'function') {
            try {
              entry.run()
            } catch (e) { /* 单项异常不影响其它项 */ }
          }
        })

        button.addEventListener('mouseenter', function () {
          setActive(items.indexOf(button))
        })

        bodyEl.appendChild(button)
        items.push(button)
      })
    })
  }

  /* ================= 上下文菜单项 ================= */

  function buildGroups(target) {
    var groups = []
    var selection = ''
    try {
      selection = trimText(window.getSelection ? window.getSelection().toString() : '', 400)
    } catch (e) {
      selection = ''
    }

    /* 选中文字 */
    if (selection) {
      groups.push({
        title: '// 选中内容',
        items: [{
          label: '复制选中文字',
          icon: 'fa fa-copy',
          run: copyAction(selection, '已复制选中文字')
        }]
      })
    }

    /* 图片 */
    var image = closest(target, 'img')
    if (image) {
      var src = image.currentSrc || image.src || image.getAttribute('data-src') || ''
      if (src) {
        groups.push({
          title: '// 图片',
          items: [{
            label: '查看原图',
            icon: 'fa fa-image',
            run: function () {
              openUrl(src)
            }
          }, {
            label: '复制图片地址',
            icon: 'fa fa-link',
            run: copyAction(src, '已复制图片地址')
          }]
        })
      }
    }

    /* 链接（图片外层的灯箱链接不重复给出） */
    var link = closest(target, 'a[href]')
    var wrappedImage = image && link && link.classList.contains('item-img')
    if (link && !wrappedImage) {
      var href = link.getAttribute('href') || ''
      if (href && !/^javascript:/i.test(href)) {
        var absolute = link.href || href
        groups.push({
          title: '// 链接',
          items: [{
            label: '在新标签页打开',
            icon: 'fa fa-external-link',
            run: function () {
              openUrl(absolute)
            }
          }, {
            label: '复制链接地址',
            icon: 'fa fa-link',
            run: copyAction(absolute, '已复制链接地址')
          }]
        })
      }
    }

    /* 代码块 */
    var pre = closest(target, 'pre')
    if (pre && !isEditable(target)) {
      var codeEl = pre.querySelector('code') || pre
      var codeText = codeEl.innerText || codeEl.textContent || ''
      groups.push({
        title: '// 代码',
        items: [{
          label: '复制代码',
          icon: 'fa fa-code',
          run: copyAction(codeText.replace(/\n+$/, ''), '已复制代码')
        }]
      })
    }

    /* 页面通用 */
    var pageItems = []
    var searchInput = doc.querySelector('#search-input')

    if (searchInput) {
      pageItems.push({
        label: selection ? '搜索「' + trimText(selection, 12) + '」' : '站内搜索',
        icon: 'fa fa-search',
        run: function () {
          openSearch(selection)
        }
      })
    }

    if (scrollTop() > 8) {
      pageItems.push({
        label: '回到顶部',
        icon: 'fa fa-angle-double-up',
        run: backTop
      })
    }

    var root = rootPath()
    if (window.location.pathname !== root && window.location.pathname !== '/' + root) {
      pageItems.push({
        label: '返回首页',
        icon: 'fa fa-home',
        run: function () {
          openUrl(root)
        }
      })
    }

    pageItems.push({
      label: '复制本页链接',
      icon: 'fa fa-clipboard',
      run: copyAction(window.location.href, '已复制本页链接')
    })

    if (doc.querySelector('#color-mode')) {
      pageItems.push({
        label: themeDark() ? '切换至亮色主题' : '切换至暗色主题',
        icon: 'fa fa-adjust',
        run: toggleTheme
      })
    }

    pageItems.push({
      label: '刷新页面',
      icon: 'fa fa-refresh',
      run: function () {
        window.location.reload()
      }
    })

    groups.push({ title: groups.length ? '// 页面' : '', items: pageItems })
    return groups
  }

  function openSearch(text) {
    var input = doc.querySelector('#search-input')
    if (!input) {
      return
    }
    var focus = function () {
      if (text) {
        input.value = text
      }
      try {
        input.focus()
      } catch (e) { /* 忽略 */ }
      try {
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
      } catch (e) { /* 老浏览器忽略 */ }
    }
    if (input.offsetParent === null && window.innerWidth <= 1024 &&
      window.header && typeof window.header.open === 'function') {
      try {
        window.header.open()
      } catch (e) { /* 忽略 */ }
      window.setTimeout(focus, 120)
    } else {
      focus()
    }
  }

  /* ================= 打开 / 关闭 ================= */

  function openMenu(x, y, target) {
    if (!panel) {
      createPanel()
    }
    var groups = buildGroups(target)
    if (!groups.length) {
      return false
    }

    render(groups)
    coordEl.textContent = 'X' + Math.round(x) + ' Y' + Math.round(y)
    active = -1

    panel.hidden = false
    panel.classList.remove('is-open')
    panel.style.left = '0px'
    panel.style.top = '0px'

    var width = panel.offsetWidth
    var height = panel.offsetHeight
    var viewWidth = window.innerWidth
    var viewHeight = window.innerHeight
    var padding = 8

    var left = x + width + padding > viewWidth ? x - width : x
    var top = y + height + padding > viewHeight ? y - height : y

    left = clamp(left, padding, Math.max(padding, viewWidth - width - padding))
    top = clamp(top, padding, Math.max(padding, viewHeight - height - padding))

    panel.style.left = left + 'px'
    panel.style.top = top + 'px'

    /* 强制一次重排，让入场动画从头播放 */
    void panel.offsetWidth
    panel.classList.add('is-open')
    opened = true
    return true
  }

  function close() {
    if (!opened) {
      return
    }
    opened = false
    active = -1
    if (panel) {
      panel.hidden = true
      panel.classList.remove('is-open')
    }
  }

  /* ================= 事件 ================= */

  function onContextMenu(event) {
    if (event.defaultPrevented) {
      return
    }
    var target = event.target
    if (!(target instanceof Element)) {
      return
    }
    if (panel && panel.contains(target)) {
      event.preventDefault()
      return
    }
    if (event.shiftKey || isEditable(target)) {
      return
    }
    if (openMenu(event.clientX, event.clientY, target)) {
      event.preventDefault()
    }
  }

  function onMouseDown(event) {
    if (!opened) {
      return
    }
    if (panel && panel.contains(event.target)) {
      return
    }
    close()
  }

  function onKeyDown(event) {
    if (!opened) {
      return
    }
    var key = event.key

    if (key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (key === 'ArrowDown') {
      event.preventDefault()
      setActive(active < 0 ? 0 : active + 1)
      return
    }
    if (key === 'ArrowUp') {
      event.preventDefault()
      setActive(active < 0 ? items.length - 1 : active - 1)
      return
    }
    if (key === 'Home') {
      event.preventDefault()
      setActive(0)
      return
    }
    if (key === 'End') {
      event.preventDefault()
      setActive(items.length - 1)
      return
    }
    if (key === 'Enter' || key === ' ') {
      if (active >= 0 && items[active]) {
        event.preventDefault()
        items[active].click()
      }
      return
    }
    if (key === 'Tab') {
      close()
    }
  }

  function onScroll(event) {
    if (!opened) {
      return
    }
    if (panel && panel.contains(event.target)) {
      return
    }
    close()
  }

  /* 移动端长按 */
  var pressTimer = 0
  var pressX = 0
  var pressY = 0
  var longPressed = false

  function onTouchStart(event) {
    if (event.touches.length !== 1) {
      window.clearTimeout(pressTimer)
      pressTimer = 0
      return
    }
    var touch = event.touches[0]
    pressX = touch.clientX
    pressY = touch.clientY
    longPressed = false
    window.clearTimeout(pressTimer)
    pressTimer = window.setTimeout(function () {
      var target = doc.elementFromPoint(pressX, pressY)
      if (!target || isEditable(target)) {
        return
      }
      if (panel && panel.contains(target)) {
        return
      }
      longPressed = openMenu(pressX, pressY, target)
    }, 520)
  }

  function onTouchMove(event) {
    var touch = event.touches[0]
    if (!pressTimer || !touch) {
      return
    }
    if (Math.abs(touch.clientX - pressX) > 12 || Math.abs(touch.clientY - pressY) > 12) {
      window.clearTimeout(pressTimer)
      pressTimer = 0
    }
  }

  function onTouchEnd(event) {
    window.clearTimeout(pressTimer)
    pressTimer = 0
    if (longPressed) {
      longPressed = false
      if (event.cancelable) {
        event.preventDefault()
      }
    }
  }

  function onTouchCancel() {
    window.clearTimeout(pressTimer)
    pressTimer = 0
    longPressed = false
  }

  doc.addEventListener('contextmenu', onContextMenu, false)
  doc.addEventListener('mousedown', onMouseDown, true)
  doc.addEventListener('keydown', onKeyDown, true)
  doc.addEventListener('scroll', onScroll, true)
  doc.addEventListener('touchstart', onTouchStart, { passive: true })
  doc.addEventListener('touchmove', onTouchMove, { passive: true })
  doc.addEventListener('touchend', onTouchEnd, { passive: false })
  doc.addEventListener('touchcancel', onTouchCancel, { passive: true })
  doc.addEventListener('pjax:send', close)
  doc.addEventListener('pjax:start', close)
  window.addEventListener('resize', close)
  window.addEventListener('blur', close)

  /* 调试入口：控制台可 arkmMenu.close() */
  window.arkmMenu = {
    open: openMenu,
    close: close
  }
})()
