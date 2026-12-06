export interface AboutModalDeps {
  version: string;
  platform: string;
  configLocation: string;
}

const FEATURES = [
  "支持 NV12 / NV21 / I420 / YV12 / P010 / YUYV / UYVY / GRAY 原始帧与 JPEG / PNG 图像，原始帧仅解码第一帧。",
  "按文件名（如 1920x1080_align）或文件大小自动推断分辨率，识别失败时可手动指定格式、stride 与 scanline。",
  "大图模式支持滚轮缩放、拖拽平移，状态栏实时显示光标处的 YUV 与 RGB 像素值。",
  "对比模式并排显示同目录下的两张图像，可同步缩放平移，并支持 A/B 交换。",
  "可将当前图像按原图分辨率导出为 JPG 或 PNG，JPG 可选质量；对比模式可导出 A 或 B，文件列表选中的文件也可直接导出。",
  "支持批量转换为 JPG / PNG，可选择输出目录，同名文件自动跳过。",
  "格式与色彩标准（BT.601 / BT.709）可在工具栏中即时切换。",
  "文件列表支持排序、多选；单选时可重命名，选中的文件可移到回收站，右键可在系统文件管理器中定位文件。",
];

type SectionEntry = [string, string] | string;

function buildSection(
  heading: string,
  className: string,
  entries: readonly SectionEntry[]
): HTMLElement {
  const wrapper = document.createElement("section");
  wrapper.className = "about-section";
  const headingElement = document.createElement("h3");
  headingElement.textContent = heading;
  const list = document.createElement("ul");
  list.className = className;
  for (const entry of entries) {
    const li = document.createElement("li");
    if (typeof entry === "string") {
      li.textContent = entry;
    } else {
      const key = document.createElement("kbd");
      key.textContent = entry[0];
      const desc = document.createElement("span");
      desc.textContent = entry[1];
      li.append(key, desc);
    }
    list.append(li);
  }
  wrapper.append(headingElement, list);
  return wrapper;
}

function openHelpDialog(
  backdropClass: string,
  titleText: string,
  content: readonly HTMLElement[]
): void {
  document.querySelector(`.${backdropClass}`)?.remove();

  const backdrop = document.createElement("div");
  backdrop.className = `modal-backdrop ${backdropClass}`;

  const modal = document.createElement("div");
  modal.className = "modal about-modal";

  const title = document.createElement("h2");
  title.textContent = titleText;

  const closeDialog = () => {
    document.removeEventListener("keydown", onKeydown);
    backdrop.remove();
  };
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
    }
  };

  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const close = document.createElement("button");
  close.className = "primary";
  close.textContent = "关闭";
  close.onclick = closeDialog;
  actions.append(close);

  modal.append(title, ...content, actions);
  backdrop.append(modal);
  backdrop.onclick = (event) => {
    if (event.target === backdrop) {
      closeDialog();
    }
  };
  document.addEventListener("keydown", onKeydown);
  document.body.append(backdrop);
}

export function createAboutModal(): { show(deps: AboutModalDeps): void } {
  return {
    show(deps) {
      const version = document.createElement("p");
      version.textContent = `版本 ${deps.version}`;

      const platform = document.createElement("p");
      platform.textContent = `平台 ${deps.platform}`;

      const config = document.createElement("p");
      config.className = "muted";
      config.textContent = `配置位置 ${deps.configLocation || "默认"}`;

      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = "本地 YUV 图像查看器，仅读取第一帧，支持 BT.601 / BT.709 Full range。";

      const features = buildSection("功能介绍", "about-list", FEATURES);

      openHelpDialog("about-backdrop", "YUV Image Viewer", [
        version,
        platform,
        config,
        note,
        features,
      ]);
    },
  };
}

export function createShortcutsModal(): { show(): void } {
  return {
    show() {
      const isMacPlatform = navigator.platform.toLowerCase().includes("mac");
      const modifier = isMacPlatform ? "⌘" : "Ctrl";
      const deleteKey = isMacPlatform ? "⌫ / Delete" : "Delete";

      const sections = [
        buildSection("文件", "about-keys", [
          [`${modifier}+O`, "打开文件"],
          [`${modifier}+Shift+O`, "打开文件夹"],
          [`${modifier}+Shift+E`, "导出为 JPG / PNG"],
          [`${modifier}+Shift+B`, "批量格式转换"],
          ["Esc", "返回文件列表"],
        ]),
        buildSection("文件列表", "about-keys", [
          ["F2", "重命名（仅单选）"],
          [deleteKey, "移到回收站"],
          [`${modifier} + 点击`, "多选文件"],
          ["Shift + 点击", "范围选择"],
        ]),
        buildSection("大图模式", "about-keys", [
          ["← / →", "上一张 / 下一张"],
          ["F", "适合窗口"],
          ["1", "实际大小（1:1）"],
          ["+ / -", "放大 / 缩小"],
        ]),
      ];

      openHelpDialog("shortcuts-backdrop", "快捷键", sections);
    },
  };
}
