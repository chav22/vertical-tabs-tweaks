"use strict";

const { Plugin, PluginSettingTab, Setting } = require("obsidian");

const TARGET_VIEW_TYPE = "vertical-tabs-lite";
const LIST_SELECTOR = `.workspace-leaf-content[data-type="${TARGET_VIEW_TYPE}"] .vt-list`;

const DEFAULT_SETTINGS = {
  fixSingleClick: true,
  enableVisualTweaks: true,
  groupFontSize: 14,
  groupFontWeight: "600",
  groupUppercase: false,
  groupHighContrast: true,
  tabFontSize: 12,
  tabIndent: 14,
  tabPaddingV: 4,
  showIndentGuide: false
};

const BODY_CLASSES = [
  "vtt-enabled",
  "vtt-group-uppercase",
  "vtt-group-contrast",
  "vtt-indent-guide"
];

const CSS_VARS = [
  "--vtt-group-font-size",
  "--vtt-group-font-weight",
  "--vtt-tab-font-size",
  "--vtt-tab-indent",
  "--vtt-tab-padding-v",
  "--vtt-tab-icon-size"
];

class VerticalTabsTweaksPlugin extends Plugin {
  constructor(app, manifest) {
    super(app, manifest);
    this.settings = { ...DEFAULT_SETTINGS };
    this.patchedProto = null;
    this.origRender = null;
    this.wrappedRender = null;
    this.pointerDownInList = false;
    this.deferredViews = new Set();
    this.releaseTimer = null;
    this.safetyTimer = null;
  }

  async onload() {
    await this.loadSettings();
    this.applyStyles();
    this.ensurePatched();

    this.addSettingTab(new VerticalTabsTweaksSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      this.ensurePatched();
    });

    this.registerEvent(
      this.app.workspace.on("layout-change", () => this.ensurePatched())
    );
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => this.ensurePatched())
    );

    this.registerDomEvent(
      document,
      "pointerdown",
      (e) => {
        if (!this.settings.fixSingleClick) return;
        if (e.button !== 0 && e.button !== 1) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (!target.closest(LIST_SELECTOR)) return;

        this.ensurePatched();
        this.pointerDownInList = true;
        if (this.releaseTimer !== null) {
          window.clearTimeout(this.releaseTimer);
          this.releaseTimer = null;
        }
        if (this.safetyTimer !== null) {
          window.clearTimeout(this.safetyTimer);
        }
        this.safetyTimer = window.setTimeout(() => {
          this.releasePointerLock();
        }, 1500);
      },
      { capture: true }
    );

    this.registerDomEvent(
      document,
      "mouseup",
      () => {
        if (!this.pointerDownInList) return;
        this.scheduleRelease();
      },
      { capture: true }
    );

    this.registerDomEvent(
      document,
      "pointercancel",
      () => this.releasePointerLock(),
      { capture: true }
    );

    this.registerDomEvent(
      document,
      "dragstart",
      () => this.releasePointerLock(),
      { capture: true }
    );

    this.registerDomEvent(
      document,
      "contextmenu",
      () => this.releasePointerLock(),
      { capture: true }
    );

    this.registerDomEvent(window, "blur", () => this.releasePointerLock());
  }

  onunload() {
    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    if (this.safetyTimer !== null) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    this.pointerDownInList = false;
    this.deferredViews.clear();

    if (
      this.patchedProto &&
      this.origRender &&
      this.patchedProto.render === this.wrappedRender
    ) {
      this.patchedProto.render = this.origRender;
    }
    this.patchedProto = null;
    this.origRender = null;
    this.wrappedRender = null;

    this.clearStyles();
  }

  ensurePatched() {
    const leaves = this.app.workspace.getLeavesOfType(TARGET_VIEW_TYPE);
    if (!leaves || leaves.length === 0) return;
    const view = leaves[0].view;
    if (!view || typeof view.render !== "function") return;

    const proto = Object.getPrototypeOf(view);
    if (!proto || proto === this.patchedProto) return;

    // Re-patch if the prototype changed (e.g. after updating or reloading the target plugin)
    if (
      this.patchedProto &&
      this.origRender &&
      this.patchedProto.render === this.wrappedRender
    ) {
      this.patchedProto.render = this.origRender;
    }

    const plugin = this;
    this.patchedProto = proto;
    this.origRender = proto.render;
    this.wrappedRender = function (...args) {
      if (plugin.settings.fixSingleClick && plugin.pointerDownInList) {
        plugin.deferredViews.add(this);
        return;
      }
      return plugin.origRender.apply(this, args);
    };
    proto.render = this.wrappedRender;
  }

  scheduleRelease() {
    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
    }
    this.releaseTimer = window.setTimeout(() => {
      this.releasePointerLock();
    }, 0);
  }

  releasePointerLock() {
    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    if (this.safetyTimer !== null) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    this.pointerDownInList = false;

    if (this.deferredViews.size === 0) return;
    const views = Array.from(this.deferredViews);
    this.deferredViews.clear();

    if (!this.origRender) return;
    for (const view of views) {
      try {
        if (view && view.listEl && view.listEl.isConnected) {
          this.origRender.call(view);
        }
      } catch (err) {
        console.error("[vertical-tabs-tweaks] Deferred render error:", err);
      }
    }
  }

  applyStyles() {
    const body = document.body;
    const s = this.settings;

    body.classList.toggle("vtt-enabled", Boolean(s.enableVisualTweaks));
    body.classList.toggle("vtt-group-uppercase", Boolean(s.groupUppercase));
    body.classList.toggle("vtt-group-contrast", Boolean(s.groupHighContrast));
    body.classList.toggle("vtt-indent-guide", Boolean(s.showIndentGuide));

    const iconSize = Math.max(11, Math.min(18, Math.round(Number(s.tabFontSize) + 1.5)));
    body.style.setProperty("--vtt-group-font-size", `${s.groupFontSize}px`);
    body.style.setProperty("--vtt-group-font-weight", `${s.groupFontWeight}`);
    body.style.setProperty("--vtt-tab-font-size", `${s.tabFontSize}px`);
    body.style.setProperty("--vtt-tab-indent", `${s.tabIndent}px`);
    body.style.setProperty("--vtt-tab-padding-v", `${s.tabPaddingV}px`);
    body.style.setProperty("--vtt-tab-icon-size", `${iconSize}px`);
  }

  clearStyles() {
    const body = document.body;
    for (const cls of BODY_CLASSES) {
      body.classList.remove(cls);
    }
    for (const prop of CSS_VARS) {
      body.style.removeProperty(prop);
    }
  }

  async loadSettings() {
    const saved = await this.loadData();
    this.settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
    this.settings.groupFontSize = this.clamp(this.settings.groupFontSize, 11, 18, DEFAULT_SETTINGS.groupFontSize);
    this.settings.tabFontSize = this.clamp(this.settings.tabFontSize, 10, 16, DEFAULT_SETTINGS.tabFontSize);
    this.settings.tabIndent = this.clamp(this.settings.tabIndent, 0, 32, DEFAULT_SETTINGS.tabIndent);
    this.settings.tabPaddingV = this.clamp(this.settings.tabPaddingV, 1, 8, DEFAULT_SETTINGS.tabPaddingV);
    if (!["400", "500", "600", "700"].includes(String(this.settings.groupFontWeight))) {
      this.settings.groupFontWeight = DEFAULT_SETTINGS.groupFontWeight;
    } else {
      this.settings.groupFontWeight = String(this.settings.groupFontWeight);
    }
  }

  clamp(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.applyStyles();
  }
}

class VerticalTabsTweaksSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  addSliderSetting(containerEl, { name, desc, min, max, step, value, format, onChange }) {
    const setting = new Setting(containerEl).setName(name).setDesc(desc);
    const valueEl = setting.controlEl.createSpan({
      cls: "vtt-slider-value",
      text: format(value)
    });
    setting.addSlider((slider) => {
      slider
        .setLimits(min, max, step)
        .setValue(value)
        .onChange(async (nextVal) => {
          valueEl.setText(format(nextVal));
          await onChange(nextVal);
        });
    });
    return setting;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    const s = this.plugin.settings;

    new Setting(containerEl)
      .setName("Behaviour")
      .setHeading();

    new Setting(containerEl)
      .setName("Single-click fix")
      .setDesc(
        "Defers Vertical Tabs Lite list re-renders while a mouse button is held inside the list, so switching tabs, collapsing groups, and closing tabs work on the first click."
      )
      .addToggle((toggle) => {
        toggle.setValue(s.fixSingleClick).onChange(async (value) => {
          this.plugin.settings.fixSingleClick = value;
          await this.plugin.saveSettings();
          if (value) {
            this.plugin.ensurePatched();
          } else {
            this.plugin.releasePointerLock();
          }
        });
      });

    new Setting(containerEl)
      .setName("Enable visual tweaks")
      .setDesc("Applies custom group heading and indented tab styling. The Recently closed section is left untouched.")
      .addToggle((toggle) => {
        toggle.setValue(s.enableVisualTweaks).onChange(async (value) => {
          this.plugin.settings.enableVisualTweaks = value;
          await this.plugin.saveSettings();
          this.display();
        });
      });

    const visualContainer = containerEl.createDiv();
    if (!s.enableVisualTweaks) {
      visualContainer.addClass("vtt-section-disabled");
    }

    new Setting(visualContainer)
      .setName("Group headings")
      .setHeading();

    new Setting(visualContainer)
      .setName("High-contrast group headings")
      .setDesc("Use the theme's normal text colour instead of faint grey.")
      .addToggle((toggle) => {
        toggle.setValue(s.groupHighContrast).onChange(async (value) => {
          this.plugin.settings.groupHighContrast = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(visualContainer)
      .setName("Uppercase headings (CAPS)")
      .setDesc("Off uses normal case for folder/group names; on keeps the default uppercase styling.")
      .addToggle((toggle) => {
        toggle.setValue(s.groupUppercase).onChange(async (value) => {
          this.plugin.settings.groupUppercase = value;
          await this.plugin.saveSettings();
        });
      });

    this.addSliderSetting(visualContainer, {
      name: "Group heading font size",
      desc: "Base font size for group headings (respects Vertical Tabs Lite's Text size scale).",
      min: 11,
      max: 18,
      step: 0.5,
      value: s.groupFontSize,
      format: (v) => `${v} px`,
      onChange: async (value) => {
        this.plugin.settings.groupFontSize = value;
        await this.plugin.saveSettings();
      }
    });

    new Setting(visualContainer)
      .setName("Group heading font weight")
      .setDesc("Font weight for group headings.")
      .addDropdown((dd) => {
        dd.addOption("400", "Normal (400)")
          .addOption("500", "Medium (500)")
          .addOption("600", "Semibold (600)")
          .addOption("700", "Bold (700)")
          .setValue(String(s.groupFontWeight))
          .onChange(async (value) => {
            this.plugin.settings.groupFontWeight = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(visualContainer)
      .setName("Grouped tabs")
      .setHeading();

    this.addSliderSetting(visualContainer, {
      name: "Tab font size",
      desc: "Base font size for open tab titles (respects Vertical Tabs Lite's Text size scale).",
      min: 10,
      max: 16,
      step: 0.5,
      value: s.tabFontSize,
      format: (v) => `${v} px`,
      onChange: async (value) => {
        this.plugin.settings.tabFontSize = value;
        await this.plugin.saveSettings();
      }
    });

    this.addSliderSetting(visualContainer, {
      name: "Tab left indent",
      desc: "Shifts the entire tab row (including active tint and accent bar) to the right when grouping is enabled.",
      min: 0,
      max: 32,
      step: 2,
      value: s.tabIndent,
      format: (v) => `${v} px`,
      onChange: async (value) => {
        this.plugin.settings.tabIndent = value;
        await this.plugin.saveSettings();
      }
    });

    this.addSliderSetting(visualContainer, {
      name: "Tab vertical padding",
      desc: "Top and bottom padding of each tab row.",
      min: 1,
      max: 8,
      step: 1,
      value: s.tabPaddingV,
      format: (v) => `${v} px`,
      onChange: async (value) => {
        this.plugin.settings.tabPaddingV = value;
        await this.plugin.saveSettings();
      }
    });

    new Setting(visualContainer)
      .setName("Vertical indent guide")
      .setDesc("Show a subtle vertical guide line to the left of grouped tabs, similar to the File Explorer tree.")
      .addToggle((toggle) => {
        toggle.setValue(s.showIndentGuide).onChange(async (value) => {
          this.plugin.settings.showIndentGuide = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Reset to defaults")
      .setDesc("Restore all Vertical Tabs Tweaks settings to their default values.")
      .addButton((btn) => {
        btn
          .setButtonText("Reset")
          .setWarning()
          .onClick(async () => {
            this.plugin.settings = { ...DEFAULT_SETTINGS };
            await this.plugin.saveSettings();
            if (this.plugin.settings.fixSingleClick) {
              this.plugin.ensurePatched();
            }
            this.display();
          });
      });
  }
}

module.exports = VerticalTabsTweaksPlugin;
