import { exportFileName, type ExportFormat } from "../../common/exportName";

export interface ExportPaneOption {
  id: "a" | "b";
  name: string;
  width: number;
  height: number;
}

export interface ExportChoice {
  pane: "a" | "b";
  format: ExportFormat;
  quality: number;
}

export type BatchScope = "all" | "selected";

export interface BatchChoice {
  format: ExportFormat;
  quality: number;
  outputDir: string;
  scope: BatchScope;
}

export interface BatchOptions {
  allCount: number;
  selectedCount: number;
  outputDir: string;
  pickDirectory: () => Promise<string | null>;
}

export interface BatchProgress {
  readonly cancelled: boolean;
  update(done: number, total: number, fileName: string): void;
  complete(summary: string): Promise<void>;
  close(): void;
}

export interface ExportModal {
  choose(panes: readonly ExportPaneOption[]): Promise<ExportChoice | null>;
  chooseBatch(options: BatchOptions): Promise<BatchChoice | null>;
  startBatchProgress(total: number): BatchProgress;
}

const QUALITY_PRESETS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "0.95", label: "高（95%）" },
  { value: "0.85", label: "标准（85%）" },
  { value: "0.7", label: "紧凑（70%）" },
];

const FORMAT_OPTIONS: ReadonlyArray<{ value: ExportFormat; label: string }> = [
  { value: "jpg", label: "JPG（有损压缩）" },
  { value: "png", label: "PNG（无损）" },
];

interface FormatForm {
  formatRow: HTMLElement;
  qualityRow: HTMLElement;
  format(): ExportFormat;
  quality(): number;
}

function createFormatForm(onChange: () => void): FormatForm {
  const formatRow = document.createElement("label");
  formatRow.className = "field";
  const formatLabel = document.createElement("span");
  formatLabel.textContent = "格式";
  const formatSelect = document.createElement("select");
  for (const option of FORMAT_OPTIONS) {
    const element = document.createElement("option");
    element.value = option.value;
    element.textContent = option.label;
    formatSelect.append(element);
  }
  formatSelect.value = "jpg";
  formatRow.append(formatLabel, formatSelect);

  const qualityRow = document.createElement("label");
  qualityRow.className = "field";
  const qualityLabel = document.createElement("span");
  qualityLabel.textContent = "质量";
  const qualitySelect = document.createElement("select");
  for (const preset of QUALITY_PRESETS) {
    const option = document.createElement("option");
    option.value = preset.value;
    option.textContent = preset.label;
    qualitySelect.append(option);
  }
  qualitySelect.value = QUALITY_PRESETS[1].value;
  qualityRow.append(qualityLabel, qualitySelect);

  const sync = () => {
    qualityRow.style.display = formatSelect.value === "png" ? "none" : "";
    onChange();
  };
  formatSelect.onchange = sync;

  return {
    formatRow,
    qualityRow,
    format: () => formatSelect.value as ExportFormat,
    quality: () => Number(qualitySelect.value),
  };
}

function createBackdrop(container: HTMLElement, titleText: string, confirmText: string) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const modal = document.createElement("div");
  modal.className = "modal";
  const title = document.createElement("h2");
  title.textContent = titleText;
  const body = document.createElement("div");
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const cancel = document.createElement("button");
  cancel.textContent = "取消";
  const confirm = document.createElement("button");
  confirm.className = "primary";
  confirm.textContent = confirmText;
  actions.append(cancel, confirm);
  modal.append(title, body, actions);
  backdrop.append(modal);
  container.append(backdrop);
  return { backdrop, body, cancel, confirm };
}

export function createExportModal(container: HTMLElement): ExportModal {
  return {
    choose(panes) {
      return new Promise<ExportChoice | null>((resolve) => {
        const { backdrop, body, cancel, confirm } = createBackdrop(
          container,
          "导出图像",
          "导出"
        );

        let paneId: "a" | "b" = panes[0].id;
        const hint = document.createElement("p");
        hint.className = "muted";

        const updateHint = () => {
          const pane = panes.find((entry) => entry.id === paneId) ?? panes[0];
          const format = form.format();
          const description = format === "png" ? "PNG 无损" : "JPEG 有损压缩";
          hint.textContent = `${pane.width} × ${pane.height} 像素 · 保存为 ${exportFileName(
            pane.name,
            format
          )}（${description}）`;
        };

        const form = createFormatForm(updateHint);

        if (panes.length > 1) {
          const imageRow = document.createElement("label");
          imageRow.className = "field";
          const imageLabel = document.createElement("span");
          imageLabel.textContent = "图像";
          const imageSelect = document.createElement("select");
          for (const pane of panes) {
            const option = document.createElement("option");
            option.value = pane.id;
            option.textContent = `${pane.id.toUpperCase()} · ${pane.name}`;
            imageSelect.append(option);
          }
          imageSelect.value = paneId;
          imageSelect.onchange = () => {
            paneId = imageSelect.value as "a" | "b";
            updateHint();
          };
          imageRow.append(imageLabel, imageSelect);
          body.append(imageRow);
        } else {
          const imageInfo = document.createElement("p");
          imageInfo.textContent = `图像：${panes[0].name}`;
          body.append(imageInfo);
        }

        body.append(form.formatRow, form.qualityRow, hint);
        updateHint();

        const close = (value: ExportChoice | null) => {
          document.removeEventListener("keydown", onKeydown);
          backdrop.remove();
          resolve(value);
        };
        const onKeydown = (event: KeyboardEvent) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close(null);
          }
        };

        document.addEventListener("keydown", onKeydown);
        cancel.onclick = () => close(null);
        confirm.onclick = () =>
          close({ pane: paneId, format: form.format(), quality: form.quality() });
        backdrop.onclick = (event) => {
          if (event.target === backdrop) {
            close(null);
          }
        };
      });
    },

    chooseBatch(options) {
      const { allCount, selectedCount, pickDirectory } = options;
      let { outputDir } = options;
      return new Promise<BatchChoice | null>((resolve) => {
        const { backdrop, body, cancel, confirm } = createBackdrop(
          container,
          "批量格式转换",
          "开始转换"
        );

        const info = document.createElement("p");

        const makeScopeOption = (value: BatchScope, labelText: string, disabled: boolean) => {
          const label = document.createElement("label");
          label.className = "scope-option";
          const input = document.createElement("input");
          input.type = "radio";
          input.name = "batch-scope";
          input.value = value;
          input.disabled = disabled;
          input.checked = value === "all" ? selectedCount < 2 : selectedCount >= 2;
          const text = document.createElement("span");
          text.textContent = labelText;
          label.append(input, text);
          return { label, input };
        };

        const scopeRow = document.createElement("div");
        scopeRow.className = "field";
        const scopeLabel = document.createElement("span");
        scopeLabel.textContent = "转换范围";
        const scopeOptions = document.createElement("div");
        scopeOptions.className = "scope-options";
        const allOption = makeScopeOption("all", `全部文件（${allCount}）`, allCount === 0);
        const selectedOption = makeScopeOption(
          "selected",
          `仅选中（${selectedCount}）`,
          selectedCount === 0
        );
        scopeOptions.append(allOption.label, selectedOption.label);
        scopeRow.append(scopeLabel, scopeOptions);

        const syncInfo = () => {
          const count = selectedOption.input.checked ? selectedCount : allCount;
          info.textContent = `将转换 ${count} 个文件，结果保存到以下目录，同名文件将被跳过。`;
        };
        allOption.input.onchange = syncInfo;
        selectedOption.input.onchange = syncInfo;

        const dirRow = document.createElement("div");
        dirRow.className = "field";
        const dirLabel = document.createElement("span");
        dirLabel.textContent = "输出目录";
        const pickButton = document.createElement("button");
        pickButton.textContent = "选择目录…";
        dirRow.append(dirLabel, pickButton);
        const dirText = document.createElement("p");
        dirText.className = "dir-text";

        const syncOutput = () => {
          dirText.textContent = outputDir;
          dirText.title = outputDir;
        };

        const hint = document.createElement("p");
        hint.className = "muted";
        const updateHint = () => {
          hint.textContent =
            form.format() === "png" ? "PNG 无损，不保留压缩质量参数" : "JPEG 有损压缩";
        };

        const form = createFormatForm(updateHint);
        body.append(
          info,
          scopeRow,
          form.formatRow,
          form.qualityRow,
          dirRow,
          dirText,
          hint
        );
        updateHint();
        syncInfo();
        syncOutput();

        pickButton.onclick = async () => {
          pickButton.disabled = true;
          try {
            const dir = await pickDirectory();
            if (dir) {
              outputDir = dir;
              syncOutput();
            }
          } catch {
            // 用户取消或选择失败时保持原目录
          } finally {
            pickButton.disabled = false;
          }
        };

        const close = (value: BatchChoice | null) => {
          document.removeEventListener("keydown", onKeydown);
          backdrop.remove();
          resolve(value);
        };
        const onKeydown = (event: KeyboardEvent) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close(null);
          }
        };

        document.addEventListener("keydown", onKeydown);
        cancel.onclick = () => close(null);
        confirm.onclick = () =>
          close({
            format: form.format(),
            quality: form.quality(),
            outputDir,
            scope: selectedOption.input.checked ? "selected" : "all",
          });
        backdrop.onclick = (event) => {
          if (event.target === backdrop) {
            close(null);
          }
        };
      });
    },

    startBatchProgress(total) {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      const modal = document.createElement("div");
      modal.className = "modal";
      const title = document.createElement("h2");
      title.textContent = "批量格式转换";
      const status = document.createElement("p");
      status.className = "progress-status";
      const track = document.createElement("div");
      track.className = "progress-track";
      const fill = document.createElement("div");
      fill.className = "progress-fill";
      track.append(fill);
      const fileLine = document.createElement("p");
      fileLine.className = "progress-file";
      const actions = document.createElement("div");
      actions.className = "modal-actions";
      const cancel = document.createElement("button");
      cancel.textContent = "取消";
      actions.append(cancel);
      modal.append(title, status, track, fileLine, actions);
      backdrop.append(modal);
      container.append(backdrop);

      let cancelled = false;
      let completed = false;
      let resolveComplete: (() => void) | null = null;

      const update = (done: number, count: number, fileName: string) => {
        if (cancelled || completed) {
          return;
        }
        const percent = count > 0 ? Math.round((done / count) * 100) : 0;
        status.textContent = `正在转换 ${done} / ${count}（${percent}%）`;
        fill.style.width = `${percent}%`;
        fileLine.textContent = fileName;
        fileLine.title = fileName;
      };

      const requestCancel = () => {
        if (cancelled || completed) {
          return;
        }
        cancelled = true;
        cancel.disabled = true;
        cancel.textContent = "正在取消…";
        status.textContent = "正在取消，等待当前文件处理完成…";
      };

      const finish = () => {
        const resolve = resolveComplete;
        resolveComplete = null;
        resolve?.();
      };

      const onKeydown = (event: KeyboardEvent) => {
        if (event.key === "Escape" || (completed && event.key === "Enter")) {
          event.preventDefault();
          if (completed) {
            finish();
          } else {
            requestCancel();
          }
        }
      };

      const close = () => {
        document.removeEventListener("keydown", onKeydown);
        finish();
        backdrop.remove();
      };

      update(0, total, "");
      document.addEventListener("keydown", onKeydown);
      cancel.onclick = () => {
        if (completed) {
          finish();
        } else {
          requestCancel();
        }
      };

      return {
        get cancelled() {
          return cancelled;
        },
        update,
        complete(summary) {
          completed = true;
          if (cancelled) {
            status.textContent = "转换已取消";
          } else {
            fill.style.width = "100%";
            status.textContent = "转换完成（100%）";
          }
          fileLine.classList.add("wrap");
          fileLine.textContent = summary;
          fileLine.title = summary;
          cancel.disabled = false;
          cancel.textContent = "确定";
          return new Promise<void>((resolve) => {
            resolveComplete = resolve;
          });
        },
        close,
      };
    },
  };
}
