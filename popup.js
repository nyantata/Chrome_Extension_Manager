class ExtensionManager {
  constructor() {
    this.extensions = []
    this.filteredExtensions = []
    this.currentTab = "all"
    this.searchQuery = ""

    this.init()
  }

  async init() {
    await this.loadExtensions()
    this.setupEventListeners()
    this.renderExtensions()
  }

  async loadExtensions() {
    try {
      // Chrome Extensions Management APIを使用して拡張機能一覧を取得
      this.extensions = await window.chrome.management.getAll()

      // 自分自身を除外
      this.extensions = this.extensions.filter((ext) => ext.id !== window.chrome.runtime.id)

      this.filterExtensions()
      this.hideLoading()
    } catch (error) {
      console.error("拡張機能の読み込みに失敗しました:", error)
      this.showError()
    }
  }

  setupEventListeners() {
    // 検索機能
    const searchInput = document.getElementById("searchInput")
    searchInput.addEventListener("input", (e) => {
      this.searchQuery = e.target.value.toLowerCase()
      this.filterExtensions()
      this.renderExtensions()
    })

    // タブ切り替え
    const navTabs = document.querySelectorAll(".nav-tab")
    navTabs.forEach((tab) => {
      tab.addEventListener("click", (e) => {
        const tabType = e.target.dataset.tab
        this.switchTab(tabType)
      })
    })
  }

  switchTab(tabType) {
    this.currentTab = tabType

    // アクティブタブの更新
    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.classList.remove("active")
    })
    document.querySelector(`[data-tab="${tabType}"]`).classList.add("active")

    this.filterExtensions()
    this.renderExtensions()
  }

  filterExtensions() {
    this.filteredExtensions = this.extensions.filter((ext) => {
      // 検索フィルター
      const matchesSearch =
        !this.searchQuery ||
        ext.name.toLowerCase().includes(this.searchQuery) ||
        (ext.description && ext.description.toLowerCase().includes(this.searchQuery))

      // タブフィルター
      let matchesTab = true
      if (this.currentTab === "enabled") {
        matchesTab = ext.enabled
      } else if (this.currentTab === "disabled") {
        matchesTab = !ext.enabled
      }

      return matchesSearch && matchesTab
    })
  }

  renderExtensions() {
    const extensionsList = document.getElementById("extensionsList")
    const emptyState = document.getElementById("emptyState")

    if (this.filteredExtensions.length === 0) {
      extensionsList.style.display = "none"
      emptyState.style.display = "block"
      return
    }

    extensionsList.style.display = "block"
    emptyState.style.display = "none"

    extensionsList.innerHTML = this.filteredExtensions.map((ext) => this.createExtensionItem(ext)).join("")

    // イベントリスナーを追加
    this.attachExtensionEventListeners()
  }

  createExtensionItem(extension) {
    const iconUrl = this.getExtensionIcon(extension)
    const statusClass = extension.enabled ? "enabled" : "disabled"
    const statusText = extension.enabled ? "有効" : "無効"

    return `
      <div class="extension-item" data-id="${extension.id}">
        <div class="extension-header">
          <div class="extension-icon">
            ${iconUrl ? `<img src="${iconUrl}" alt="${extension.name}" style="width: 100%; height: 100%; border-radius: 6px;">` : "🧩"}
          </div>
          <div class="extension-info">
            <div class="extension-name" title="${extension.name}">${extension.name}</div>
            <div class="extension-version">v${extension.version}</div>
          </div>
          <div class="extension-status">
            <div class="status-indicator ${statusClass}"></div>
            <span class="status-text">${statusText}</span>
          </div>
        </div>
        
        ${extension.description ? `<div class="extension-description">${extension.description}</div>` : ""}
        
        <div class="extension-actions">
          ${this.createActionButtons(extension)}
        </div>
      </div>
    `
  }

  createActionButtons(extension) {
    const buttons = []

    if (extension.enabled) {
      buttons.push(
        `<button class="action-button danger" data-action="disable" data-id="${extension.id}">無効にする</button>`,
      )

      // アプリタイプの拡張機能の場合、起動ボタンを追加
      if (extension.type === "packaged_app") {
        buttons.push(
          `<button class="action-button primary" data-action="launch" data-id="${extension.id}">起動</button>`,
        )
      }
    } else {
      buttons.push(
        `<button class="action-button primary" data-action="enable" data-id="${extension.id}">有効にする</button>`,
      )
    }

    // オプションページがある場合
    if (extension.optionsUrl) {
      buttons.push(`<button class="action-button" data-action="options" data-id="${extension.id}">設定</button>`)
    }

    // アンインストールボタン（システム拡張機能以外）
    if (extension.mayDisable) {
      buttons.push(`<button class="action-button" data-action="uninstall" data-id="${extension.id}">削除</button>`)
    }

    return buttons.join("")
  }

  attachExtensionEventListeners() {
    const actionButtons = document.querySelectorAll(".action-button")
    actionButtons.forEach((button) => {
      button.addEventListener("click", async (e) => {
        const action = e.target.dataset.action
        const extensionId = e.target.dataset.id

        try {
          await this.handleExtensionAction(action, extensionId)
        } catch (error) {
          console.error(`アクション ${action} の実行に失敗しました:`, error)
        }
      })
    })
  }

  async handleExtensionAction(action, extensionId) {
    switch (action) {
      case "enable":
        await window.chrome.management.setEnabled(extensionId, true)
        break
      case "disable":
        await window.chrome.management.setEnabled(extensionId, false)
        break
      case "launch":
        await window.chrome.management.launchApp(extensionId)
        break
      case "options":
        const extension = this.extensions.find((ext) => ext.id === extensionId)
        if (extension.optionsUrl) {
          window.chrome.tabs.create({ url: extension.optionsUrl })
        }
        break
      case "uninstall":
        if (confirm("この拡張機能を削除してもよろしいですか？")) {
          await window.chrome.management.uninstall(extensionId)
        }
        break
    }

    // 拡張機能リストを再読み込み
    await this.loadExtensions()
    this.renderExtensions()
  }

  getExtensionIcon(extension) {
    if (extension.icons && extension.icons.length > 0) {
      // 最適なサイズのアイコンを選択
      const icon = extension.icons.find((icon) => icon.size >= 32) || extension.icons[0]
      return icon.url
    }
    return null
  }

  hideLoading() {
    document.getElementById("loadingState").style.display = "none"
    document.getElementById("extensionsList").style.display = "block"
  }

  showError() {
    document.getElementById("loadingState").innerHTML = `
      <p style="color: #ff6b6b;">拡張機能の読み込みに失敗しました</p>
    `
  }
}

// ポップアップが開かれたときに初期化
document.addEventListener("DOMContentLoaded", () => {
  new ExtensionManager()
})
