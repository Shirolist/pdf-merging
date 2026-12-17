import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

let activeDocument;
let activeTask;

export async function renderPdfPage(bytes, pageNumber, canvas, stageWidth) {
  if (typeof activeTask?.cancel === "function") activeTask.cancel();
  activeTask = undefined;
  if (activeDocument) {
    await activeDocument.destroy();
    activeDocument = undefined;
  }

  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  activeTask = loadingTask;
  const document = await loadingTask.promise;
  if (activeTask !== loadingTask) {
    await document.destroy();
    return null;
  }
  activeDocument = document;

  const visiblePage = Math.max(1, Math.min(pageNumber, document.numPages));
  const page = await document.getPage(visiblePage);
  const baseViewport = page.getViewport({ scale: 1 });
  const maxWidth = Math.max(280, Math.min(780, stageWidth - 36));
  const viewport = page.getViewport({
    scale: Math.min(1.35, maxWidth / baseViewport.width),
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.ceil(viewport.width * pixelRatio);
  canvas.height = Math.ceil(viewport.height * pixelRatio);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const renderTask = page.render({
    canvas,
    viewport,
    transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0],
  });
  activeTask = renderTask;

  try {
    await renderTask.promise;
  } catch (error) {
    if (error?.name !== "RenderingCancelledException") throw error;
    return null;
  }

  if (activeTask !== renderTask) return null;
  activeTask = loadingTask;
  return { pageCount: document.numPages, pageNumber: visiblePage, viewport };
}
