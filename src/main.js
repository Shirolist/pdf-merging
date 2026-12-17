import {
  extractPdfPages,
  mergePdfFiles,
  rotatePdfFile,
} from "./pdfOperations.js";
import "./style.css";

const tools = {
  merge: {
    eyebrow: "COMBINE DOCUMENTS",
    title: "Merge PDFs",
    description: "Add two or more PDFs. Arrange them in the order you want.",
    button: "Merge PDFs",
  },
  split: {
    eyebrow: "PICK YOUR PAGES",
    title: "Extract pages",
    description: "Choose the pages to keep. Use commas and ranges, like 1-3, 5.",
    button: "Extract pages",
  },
  rotate: {
    eyebrow: "ADJUST ORIENTATION",
    title: "Rotate pages",
    description: "Choose a rotation and apply it to every page in your PDF.",
    button: "Rotate PDF",
  },
};

const state = {
  tool: "merge",
  files: [],
  busy: false,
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
};

function setStatus(message, kind = "") {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status-message${kind ? ` ${kind}` : ""}`;
}

function isPdf(file) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function addFiles(fileList) {
  const incoming = [...fileList];
  const invalidFiles = incoming.filter((file) => !isPdf(file));

  if (invalidFiles.length) {
    setStatus("Please choose PDF files only.", "error");
  } else {
    setStatus("Files are ready. They stay on this device.", "success");
  }

  const validFiles = incoming.filter(isPdf);
  if (state.tool === "merge") {
    const known = new Set(state.files.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
    for (const file of validFiles) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (!known.has(key)) {
        known.add(key);
        state.files.push(file);
      }
    }
  } else if (validFiles.length) {
    state.files = [validFiles[0]];
    if (validFiles.length > 1) {
      setStatus("This tool uses one PDF at a time. The first file was selected.", "info");
    }
  }

  renderFiles();
  renderSettings();
}

function renderFiles() {
  elements.fileList.replaceChildren();
  elements.fileListWrap.hidden = state.files.length === 0;
  elements.fileCount.textContent = state.files.length
    ? `(${state.files.length})`
    : "";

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

function renderSettings() {
  elements.settingsRow.replaceChildren();
  elements.settingsRow.hidden = state.files.length === 0 || state.tool === "merge";
  if (elements.settingsRow.hidden) return;

  const label = document.createElement("label");
  label.className = "settings-label";
  label.htmlFor = state.tool === "split" ? "pageRanges" : "rotation";
  label.textContent = state.tool === "split" ? "Pages to extract" : "Rotate every page";

  if (state.tool === "split") {
    const input = document.createElement("input");
    input.id = "pageRanges";
    input.className = "settings-input";
    input.type = "text";
    input.placeholder = "e.g. 1-3, 5";
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Page numbers or ranges to extract");
    elements.settingsRow.append(label, input);
  } else {
    const select = document.createElement("select");
    select.id = "rotation";
    select.className = "settings-input";
    select.setAttribute("aria-label", "Rotation angle");
    for (const angle of [90, 180, 270]) {
      const option = document.createElement("option");
      option.value = String(angle);
      option.textContent = `${angle}° clockwise`;
      select.append(option);
    }
    elements.settingsRow.append(label, select);
  }
}

function renderRunButton() {
  const requiredFiles = state.tool === "merge" ? 2 : 1;
  elements.runButton.disabled = state.busy || state.files.length < requiredFiles;
  elements.runButtonText.textContent = state.busy ? "Working…" : tools[state.tool].button;
}

function selectTool(tool) {
  if (!tools[tool] || state.busy) return;
  state.tool = tool;
  state.files = [];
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
  setStatus("Nothing is uploaded to a server.");
  renderFiles();
  renderSettings();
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

async function runTool() {
  if (elements.runButton.disabled) return;
  state.busy = true;
  renderRunButton();
  setStatus("Working locally in your browser…");

  try {
    let result;
    if (state.tool === "merge") result = await mergePdfFiles(state.files);
    if (state.tool === "split") {
      result = await extractPdfPages(
        state.files[0],
        document.querySelector("#pageRanges").value,
      );
    }
    if (state.tool === "rotate") {
      result = await rotatePdfFile(
        state.files[0],
        Number(document.querySelector("#rotation").value),
      );
    }
    savePdf(result.bytes, result.filename);
    setStatus("Done. Your PDF download should begin shortly.", "success");
  } catch (error) {
    console.error("PDF operation failed:", error);
    const reason =
      error instanceof Error ? error.message : "The PDF could not be processed.";
    setStatus(reason, "error");
  } finally {
    state.busy = false;
    renderFiles();
  }
}

elements.toolCards.forEach((card) => {
  card.addEventListener("click", () => selectTool(card.dataset.tool));
});

elements.browseButton.addEventListener("click", () => elements.fileInput.click());
elements.addMoreButton.addEventListener("click", () => elements.fileInput.click());
elements.fileInput.addEventListener("change", (event) => {
  addFiles(event.currentTarget.files);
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
  addFiles(event.dataTransfer.files);
});

elements.fileList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-file-action]");
  if (!button || state.busy) return;

  const index = Number(button.dataset.fileIndex);
  const action = button.dataset.fileAction;
  if (action === "remove") state.files.splice(index, 1);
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
  setStatus(state.files.length ? "Files are ready." : "Nothing is uploaded to a server.");
});

elements.runButton.addEventListener("click", runTool);

renderFiles();
