import {
  addImageToPdf,
  addPageNumbers,
  addTextToPdf,
  cropPdfPage,
  extractPdfPages,
  mergePdfFiles,
  removePdfPages,
  rotatePdfFile,
} from "./pdfOperations.js";
import "./style.css";

const tools = {
  merge: {
    eyebrow: "COMBINE DOCUMENTS",
    title: "Merge PDFs",
    description: "Add two or more PDFs. Arrange them in the order you want.",
    button: "Merge PDFs",
    hint: "Choose two or more PDFs to combine them in the order listed.",
  },
  split: {
    eyebrow: "PICK YOUR PAGES",
    title: "Extract pages",
    description: "Choose the pages to keep. Use commas and ranges, like 1-3, 5.",
    button: "Extract pages",
    hint: "Enter page numbers or ranges to keep, such as 1-3, 5.",
  },
  rotate: {
    eyebrow: "ADJUST ORIENTATION",
    title: "Rotate pages",
    description: "Choose a rotation and apply it to every page in your PDF.",
    button: "Rotate PDF",
    hint: "This rotates all pages in the current document.",
  },
  view: {
    eyebrow: "READ YOUR DOCUMENT",
    title: "View PDF",
    description: "Browse pages in your PDF, then download a copy if you like.",
    button: "View PDF",
    hint: "Use the arrows to browse pages. This preview stays on your device.",
  },
  text: {
    eyebrow: "ADD A TEXT NOTE",
    title: "Add text",
    description: "Type a note. Click the page to position it, or use the default placement.",
    button: "Add text",
    hint: "Click the page for exact placement. Without a click, text is added near the top-left.",
  },
  crop: {
    eyebrow: "TRIM A PAGE",
    title: "Crop page",
    description: "Drag over the page to choose the area you want to keep.",
    button: "Apply crop",
    hint: "Drag a rectangle over the page, then apply the crop.",
  },
  number: {
    eyebrow: "NUMBER YOUR PAGES",
    title: "Page numbers",
    description: "Add a centered page number to every page in the document.",
    button: "Add page numbers",
    hint: "Numbers are placed along the bottom of each page.",
  },
  remove: {
    eyebrow: "REMOVE UNWANTED PAGES",
    title: "Remove pages",
    description: "Choose pages to delete, using commas and ranges like 2, 4-6.",
    button: "Remove pages",
    hint: "Enter the page numbers to remove. A PDF must keep at least one page.",
  },
  image: {
    eyebrow: "ADD AN IMAGE",
    title: "Add image",
    description: "Choose a PNG or JPEG, then click the page to place it.",
    button: "Place image",
    hint: "Click the page to choose the image's lower-left corner.",
  },
};

const state = {
  tool: "merge",
  files: [],
  sourceFile: null,
  pdfBytes: null,
  pageCount: 0,
  currentPage: 1,
  viewport: null,
  pendingPlacement: null,
  pendingCrop: null,
  cropStart: null,
  imageFile: null,
  busy: false,
  dirty: false,
  renderGeneration: 0,
};

const elements = {
  toolCards: [...document.querySelectorAll(".tool-card")],
  eyebrow: document.querySelector("#toolEyebrow"),
  title: document.querySelector("#active-tool-title"),
  description: document.querySelector("#toolDescription"),
  fileInput: document.querySelector("#fileInput"),
  dropzone: document.querySelector("#dropzone"),
  browseButton: document.querySelector("#browseButton"),
  addMoreButton: document.querySelector("#addMoreButton"),
  fileListWrap: document.querySelector("#fileListWrap"),
  fileList: document.querySelector("#fileList"),
  fileCount: document.querySelector("#fileCount"),
  settingsRow: document.querySelector("#settingsRow"),
  runButton: document.querySelector("#runButton"),
  runButtonText: document.querySelector("#runButtonText"),
  statusMessage: document.querySelector("#statusMessage"),
  previewPanel: document.querySelector("#previewPanel"),
  previewHint: document.querySelector("#previewHint"),
  pageIndicator: document.querySelector("#pageIndicator"),
  previousPage: document.querySelector("#previousPage"),
  nextPage: document.querySelector("#nextPage"),
  downloadButton: document.querySelector("#downloadButton"),
  pageStage: document.querySelector("#pageStage"),
  canvas: document.querySelector("#pdfCanvas"),
  selectionBox: document.querySelector("#selectionBox"),
};

function setStatus(message, kind = "") {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status-message${kind ? ` ${kind}` : ""}`;
}

function isPdf(file) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function uniqueFiles(files) {
  const known = new Set(
    state.files.map((file) => `${file.name}:${file.size}:${file.lastModified}`),
  );
  return files.filter((file) => {
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}

async function addFiles(fileList) {
  const incoming = [...fileList];
  const validFiles = incoming.filter(isPdf);
  if (incoming.length !== validFiles.length) {
    setStatus("Please choose PDF files only.", "error");
  }
  if (!validFiles.length) return;

  if (state.tool === "merge") {
    state.files.push(...uniqueFiles(validFiles));
    if (!state.sourceFile && state.files.length) state.sourceFile = state.files[0];
    renderFiles();
    renderSettings();
    if (incoming.length === validFiles.length) setStatus("Files are ready to merge.", "success");
    return;
  }

  state.sourceFile = validFiles[0];
  state.files = [state.sourceFile];
  state.pdfBytes = new Uint8Array(await state.sourceFile.arrayBuffer());
  state.dirty = false;
  state.currentPage = 1;
  state.pageCount = 0;
  state.pendingPlacement = null;
  state.pendingCrop = null;
  state.imageFile = null;
  renderFiles();
  renderSettings();
  await renderPreview();
  if (validFiles.length > 1) {
    setStatus("This tool uses one PDF at a time. The first file was selected.", "info");
  } else {
    setStatus("PDF ready. It stays on this device.", "success");
  }
}

function renderFiles() {
  elements.fileList.replaceChildren();
  elements.fileListWrap.hidden = state.files.length === 0;
  elements.fileCount.textContent = state.files.length ? `(${state.files.length})` : "";

  state.files.forEach((file, index) => {
    const item = document.createElement("li");
    item.className = "file-item";

    const icon = document.createElement("span");
    icon.className = "file-type";
    icon.textContent = "PDF";
    icon.setAttribute("aria-hidden", "true");

    const details = document.createElement("span");
    details.className = "file-details";
    const name = document.createElement("strong");
    name.textContent = file.name;
    const size = document.createElement("span");
    size.textContent = formatFileSize(file.size);
    details.append(name, size);

    const actions = document.createElement("span");
    actions.className = "file-actions";
    if (state.tool === "merge") {
      actions.append(
        makeFileAction("↑", "Move file up", index, "up", index === 0),
        makeFileAction("↓", "Move file down", index, "down", index === state.files.length - 1),
      );
    }
    actions.append(makeFileAction("×", "Remove file", index, "remove", false));
    item.append(icon, details, actions);
    elements.fileList.append(item);
  });

  renderRunButton();
}

function makeFileAction(label, accessibleName, index, action, disabled) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon-button";
  button.textContent = label;
  button.setAttribute("aria-label", `${accessibleName}: ${state.files[index].name}`);
  button.dataset.fileAction = action;
  button.dataset.fileIndex = String(index);
  button.disabled = disabled || state.busy;
  return button;
}

function appendField(labelText, id, type, value, extra = {}) {
  const field = document.createElement("label");
  field.className = "settings-field";
  field.htmlFor = id;
  const label = document.createElement("span");
  label.className = "settings-label";
  label.textContent = labelText;
  const input = document.createElement("input");
  input.id = id;
  input.className = "settings-input";
  input.type = type;
  input.value = value;
  for (const [key, fieldValue] of Object.entries(extra)) {
    input[key] = fieldValue;
  }
  input.addEventListener("input", renderRunButton);
  field.append(label, input);
  elements.settingsRow.append(field);
  return input;
}

function appendHint(text) {
  const hint = document.createElement("p");
  hint.className = "settings-hint";
  hint.textContent = text;
  elements.settingsRow.append(hint);
}

function renderSettings() {
  elements.settingsRow.replaceChildren();
  elements.settingsRow.hidden = state.tool === "merge" || state.tool === "view";

  if (state.tool === "split" || state.tool === "remove") {
    appendField(
      state.tool === "split" ? "Pages to keep" : "Pages to remove",
      "pageRanges",
      "text",
      "",
      { placeholder: state.tool === "split" ? "e.g. 1-3, 5" : "e.g. 2, 4-6" },
    );
    appendHint("Use page numbers starting at 1. Separate ranges with commas.");
  }

  if (state.tool === "rotate") {
    const field = document.createElement("label");
    field.className = "settings-field";
    field.htmlFor = "rotation";
    const label = document.createElement("span");
    label.className = "settings-label";
    label.textContent = "Rotation";
    const select = document.createElement("select");
    select.id = "rotation";
    select.className = "settings-input";
    for (const angle of [90, 180, 270]) {
      const option = document.createElement("option");
      option.value = String(angle);
      option.textContent = `${angle}° clockwise`;
      select.append(option);
    }
    field.append(label, select);
    elements.settingsRow.append(field);
  }

  if (state.tool === "text") {
    appendField("Text to add", "textValue", "text", "", {
      placeholder: "Type your note",
      maxLength: 300,
    });
    appendField("Size (pt)", "textSize", "number", "18", {
      min: "6",
      max: "96",
    });
    appendHint("Click the page for exact placement, or leave it unselected to use the default top-left position.");
  }

  if (state.tool === "crop") {
    appendHint("Drag a rectangle on the page preview. Cropping changes the visible page area.");
  }

  if (state.tool === "number") {
    appendField("Start numbering at", "numberStart", "number", "1", {
      min: "1",
      step: "1",
    });
    appendField("Size (pt)", "numberSize", "number", "10", {
      min: "6",
      max: "36",
    });
  }

  if (state.tool === "image") {
    const field = document.createElement("label");
    field.className = "settings-field";
    field.htmlFor = "imageFile";
    const label = document.createElement("span");
    label.className = "settings-label";
    label.textContent = "PNG or JPEG image";
    const input = document.createElement("input");
    input.id = "imageFile";
    input.className = "settings-input";
    input.type = "file";
    input.accept = "image/png,image/jpeg,.png,.jpg,.jpeg";
    input.addEventListener("change", (event) => {
      state.imageFile = event.currentTarget.files?.[0] ?? null;
      renderRunButton();
    });
    field.append(label, input);
    elements.settingsRow.append(field);
    appendField("Width (pt)", "imageWidth", "number", "140", {
      min: "16",
      max: "1000",
    });
    appendHint("Choose an image, then click the page to place its lower-left corner.");
  }

  renderRunButton();
}

function renderRunButton() {
  const hasSingleFile = Boolean(state.pdfBytes && state.pageCount > 0);
  const isMerge = state.tool === "merge";
  const needsPlacement = state.tool === "image";
  const hasPageRanges = ["split", "remove"].includes(state.tool);
  const actionReady =
    (needsPlacement
      ? Boolean(
          state.pendingPlacement &&
            (state.tool !== "image" || state.imageFile),
        )
      : state.tool === "text"
        ? Boolean(document.querySelector("#textValue")?.value.trim())
      : state.tool === "crop"
        ? Boolean(state.pendingCrop)
        : hasPageRanges
          ? Boolean(document.querySelector("#pageRanges")?.value.trim())
          : true);
  const isReady =
    isMerge
      ? state.files.length >= 2
      : hasSingleFile && actionReady;

  elements.runButton.hidden = state.tool === "view";
  elements.runButton.disabled = state.busy || !isReady;
  elements.runButtonText.textContent = state.busy ? "Working…" : tools[state.tool].button;
  elements.downloadButton.disabled = !hasSingleFile || state.busy;
}

function selectTool(tool) {
  if (!tools[tool] || state.busy) return;

  if (state.tool === "merge" && tool !== "merge" && state.files.length > 0) {
    state.files = [state.files[0]];
    state.sourceFile = state.files[0];
    void loadSourceFile(state.sourceFile);
  } else if (tool === "merge" && state.sourceFile && state.files.length === 0) {
    state.files = [state.sourceFile];
  }

  state.tool = tool;
  state.pendingPlacement = null;
  state.pendingCrop = null;
  state.cropStart = null;
  state.imageFile = null;
  elements.selectionBox.hidden = true;
  elements.fileInput.multiple = tool === "merge";
  elements.fileInput.value = "";

  for (const card of elements.toolCards) {
    const active = card.dataset.tool === tool;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-selected", String(active));
  }

  const config = tools[tool];
  elements.eyebrow.textContent = config.eyebrow;
  elements.title.textContent = config.title;
  elements.description.textContent = config.description;
  elements.previewHint.textContent = config.hint;
  setStatus(state.files.length ? "Ready. Your file stays on this device." : "Nothing is uploaded to a server.");
  renderFiles();
  renderSettings();
  void renderPreview();
}

async function loadSourceFile(file) {
  state.sourceFile = file;
  state.pdfBytes = new Uint8Array(await file.arrayBuffer());
  state.currentPage = 1;
  state.pageCount = 0;
  state.dirty = false;
  await renderPreview();
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

function savePdf(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function outputFilename() {
  const base = (state.sourceFile?.name ?? "document.pdf").replace(/\.pdf$/i, "");
  return `${base}${state.dirty ? "-edited" : ""}.pdf`;
}

function downloadCurrentPdf() {
  if (state.pdfBytes) savePdf(state.pdfBytes, outputFilename());
}

async function renderPreview() {
  const generation = ++state.renderGeneration;
  const shouldShow = state.tool !== "merge" && Boolean(state.pdfBytes);
  elements.previewPanel.hidden = !shouldShow;
  elements.selectionBox.hidden = true;

  if (!shouldShow) {
    state.viewport = null;
    renderRunButton();
    return;
  }

  elements.previewHint.textContent = tools[state.tool].hint;
  try {
    const { renderPdfPage } = await import("./pdfViewer.js");
    if (generation !== state.renderGeneration) return;
    const result = await renderPdfPage(
      state.pdfBytes,
      state.currentPage,
      elements.canvas,
      elements.pageStage.clientWidth,
    );
    if (!result || generation !== state.renderGeneration) return;
    state.pageCount = result.pageCount;
    state.currentPage = result.pageNumber;
    state.viewport = result.viewport;
    elements.pageIndicator.textContent = `Page ${state.currentPage} of ${state.pageCount}`;
    elements.previousPage.disabled = state.currentPage <= 1;
    elements.nextPage.disabled = state.currentPage >= state.pageCount;
    elements.canvas.classList.toggle(
      "placement-mode",
      state.tool === "text" || state.tool === "image",
    );
    elements.canvas.classList.toggle("crop-mode", state.tool === "crop");
    renderRunButton();
  } catch (error) {
    console.error("PDF preview failed:", error);
    setStatus("This PDF could not be previewed. It may be damaged or password-protected.", "error");
    renderRunButton();
  }
}

function canvasPoint(event) {
  const rect = elements.canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * state.viewport.width;
  const y = ((event.clientY - rect.top) / rect.height) * state.viewport.height;
  const [pdfX, pdfY] = state.viewport.convertToPdfPoint(x, y);
  return {
    screenX: (event.clientX - rect.left) * (elements.canvas.clientWidth / rect.width),
    screenY: (event.clientY - rect.top) * (elements.canvas.clientHeight / rect.height),
    x: pdfX,
    y: pdfY,
  };
}

function updateSelectionBox(start, end) {
  const left = Math.min(start.screenX, end.screenX);
  const top = Math.min(start.screenY, end.screenY);
  elements.selectionBox.style.left = `${elements.canvas.offsetLeft + left}px`;
  elements.selectionBox.style.top = `${elements.canvas.offsetTop + top}px`;
  elements.selectionBox.style.width = `${Math.abs(end.screenX - start.screenX)}px`;
  elements.selectionBox.style.height = `${Math.abs(end.screenY - start.screenY)}px`;
  elements.selectionBox.hidden = false;
}

async function runTool() {
  if (elements.runButton.disabled || state.busy) return;
  state.busy = true;
  renderRunButton();
  setStatus("Working locally in your browser…");

  try {
    if (state.tool === "merge") {
      const result = await mergePdfFiles(state.files);
      savePdf(result.bytes, result.filename);
      setStatus("PDFs merged. Your download should begin shortly.", "success");
      return;
    }

    let updatedBytes;
    if (state.tool === "split") {
      const result = await extractPdfPages(
        state.pdfBytes,
        document.querySelector("#pageRanges").value,
      );
      updatedBytes = result.bytes;
    } else if (state.tool === "rotate") {
      const angle = Number(document.querySelector("#rotation").value);
      const output = await rotatePdfFile(state.pdfBytes, angle);
      updatedBytes = output.bytes;
    } else if (state.tool === "text") {
      updatedBytes = await addTextToPdf(
        state.pdfBytes,
        state.currentPage,
        document.querySelector("#textValue").value,
        state.pendingPlacement,
        Number(document.querySelector("#textSize").value),
      );
    } else if (state.tool === "crop") {
      if (!state.pendingCrop) throw new Error("Drag a crop area on the page first.");
      updatedBytes = await cropPdfPage(
        state.pdfBytes,
        state.currentPage,
        state.pendingCrop,
      );
    } else if (state.tool === "number") {
      updatedBytes = await addPageNumbers(
        state.pdfBytes,
        Number(document.querySelector("#numberStart").value),
        Number(document.querySelector("#numberSize").value),
      );
    } else if (state.tool === "remove") {
      updatedBytes = await removePdfPages(
        state.pdfBytes,
        document.querySelector("#pageRanges").value,
      );
    } else if (state.tool === "image") {
      updatedBytes = await addImageToPdf(
        state.pdfBytes,
        state.currentPage,
        state.imageFile,
        state.pendingPlacement,
        Number(document.querySelector("#imageWidth").value),
      );
    }

    if (!updatedBytes) return;
    state.pdfBytes = updatedBytes instanceof Uint8Array
      ? updatedBytes
      : new Uint8Array(updatedBytes);
    state.dirty = true;
    state.pendingPlacement = null;
    state.pendingCrop = null;
    state.cropStart = null;
    state.imageFile = null;
    state.currentPage = Math.min(state.currentPage, Math.max(1, state.pageCount - 1));
    elements.selectionBox.hidden = true;
    await renderPreview();
    setStatus("Change applied. Download the updated PDF when you’re ready.", "success");
  } catch (error) {
    console.error("PDF operation failed:", error);
    const reason =
      error instanceof Error ? error.message : "The PDF could not be processed.";
    setStatus(reason, "error");
  } finally {
    state.busy = false;
    renderFiles();
    renderRunButton();
  }
}

elements.toolCards.forEach((card) => {
  card.addEventListener("click", () => selectTool(card.dataset.tool));
});

elements.browseButton.addEventListener("click", () => elements.fileInput.click());
elements.addMoreButton.addEventListener("click", () => elements.fileInput.click());
elements.fileInput.addEventListener("change", (event) => {
  void addFiles(event.currentTarget.files).catch((error) => {
    console.error("Could not open PDF:", error);
    setStatus(error instanceof Error ? error.message : "Could not open the selected PDF.", "error");
  });
  event.currentTarget.value = "";
});

elements.dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  elements.dropzone.classList.add("is-dragging");
});
elements.dropzone.addEventListener("dragleave", (event) => {
  if (!elements.dropzone.contains(event.relatedTarget)) {
    elements.dropzone.classList.remove("is-dragging");
  }
});
elements.dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  elements.dropzone.classList.remove("is-dragging");
  void addFiles(event.dataTransfer.files).catch((error) => {
    console.error("Could not open PDF:", error);
    setStatus(error instanceof Error ? error.message : "Could not open the selected PDF.", "error");
  });
});

elements.fileList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-file-action]");
  if (!button || state.busy) return;
  const index = Number(button.dataset.fileIndex);
  const action = button.dataset.fileAction;
  if (action === "remove") {
    const [removed] = state.files.splice(index, 1);
    if (removed === state.sourceFile) {
      state.sourceFile = state.files[0] ?? null;
      state.pdfBytes = null;
      state.pageCount = 0;
      if (state.sourceFile && state.tool !== "merge") {
        void loadSourceFile(state.sourceFile);
      }
    }
  }
  if (action === "up" && index > 0) {
    [state.files[index - 1], state.files[index]] = [
      state.files[index],
      state.files[index - 1],
    ];
  }
  if (action === "down" && index < state.files.length - 1) {
    [state.files[index + 1], state.files[index]] = [
      state.files[index],
      state.files[index + 1],
    ];
  }
  renderFiles();
  renderSettings();
  void renderPreview();
});

elements.previousPage.addEventListener("click", () => {
  if (state.currentPage <= 1) return;
  state.currentPage -= 1;
  state.pendingPlacement = null;
  state.pendingCrop = null;
  void renderPreview();
});

elements.nextPage.addEventListener("click", () => {
  if (state.currentPage >= state.pageCount) return;
  state.currentPage += 1;
  state.pendingPlacement = null;
  state.pendingCrop = null;
  void renderPreview();
});

elements.downloadButton.addEventListener("click", downloadCurrentPdf);
elements.runButton.addEventListener("click", runTool);

elements.canvas.addEventListener("click", (event) => {
  if (!state.viewport || !["text", "image"].includes(state.tool)) return;
  state.pendingPlacement = canvasPoint(event);
  setStatus(`Placement selected on page ${state.currentPage}.`, "info");
  renderRunButton();
});

elements.canvas.addEventListener("pointerdown", (event) => {
  if (state.tool !== "crop" || !state.viewport) return;
  event.preventDefault();
  state.cropStart = canvasPoint(event);
  state.pendingCrop = null;
  elements.canvas.setPointerCapture(event.pointerId);
  updateSelectionBox(state.cropStart, state.cropStart);
  renderRunButton();
});

elements.canvas.addEventListener("pointermove", (event) => {
  if (!state.cropStart || state.tool !== "crop") return;
  updateSelectionBox(state.cropStart, canvasPoint(event));
});

elements.canvas.addEventListener("pointerup", (event) => {
  if (!state.cropStart || state.tool !== "crop") return;
  const start = state.cropStart;
  const end = canvasPoint(event);
  state.cropStart = null;
  state.pendingCrop = {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
  if (state.pendingCrop.width < 8 || state.pendingCrop.height < 8) {
    state.pendingCrop = null;
    elements.selectionBox.hidden = true;
    setStatus("Drag a larger crop area on the page.", "info");
  } else {
    setStatus(`Crop area selected on page ${state.currentPage}.`, "info");
  }
  renderRunButton();
});

window.addEventListener("resize", () => {
  if (state.pdfBytes && state.tool !== "merge") void renderPreview();
});

renderFiles();
renderSettings();
