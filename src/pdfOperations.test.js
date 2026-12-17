import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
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

async function createPdf(name, pageCount = 3) {
  const document = await PDFDocument.create();
  for (let index = 0; index < pageCount; index += 1) {
    document.addPage([612, 792]);
  }
  return new File([await document.save()], name, { type: "application/pdf" });
}

test("merges files in the requested order", async () => {
  const first = await createPdf("first.pdf", 2);
  const second = await createPdf("second.pdf", 1);
  const result = await mergePdfFiles([first, second]);
  const document = await PDFDocument.load(result.bytes);

  assert.equal(result.filename, "first-merged.pdf");
  assert.equal(document.getPageCount(), 3);
});

test("extracts selected pages and rejects out-of-range pages", async () => {
  const file = await createPdf("source.pdf", 3);
  const result = await extractPdfPages(file, "1, 3");
  assert.equal((await PDFDocument.load(result.bytes)).getPageCount(), 2);
  await assert.rejects(() => extractPdfPages(file, "4"), /outside this PDF/);
});

test("rotates each page by the selected angle", async () => {
  const file = await createPdf("source.pdf", 2);
  const result = await rotatePdfFile(file, 90);
  const document = await PDFDocument.load(result.bytes);
  assert.deepEqual(
    document.getPages().map((page) => page.getRotation().angle),
    [90, 90],
  );
});

test("adds text at a page coordinate and crops the selected page area", async () => {
  const file = await createPdf("source.pdf", 2);
  const textBytes = await addTextToPdf(
    new Uint8Array(await file.arrayBuffer()),
    2,
    "Review copy",
    { x: 80, y: 120 },
    16,
  );
  const croppedBytes = await cropPdfPage(textBytes, 2, {
    x: 50,
    y: 60,
    width: 280,
    height: 360,
  });
  const document = await PDFDocument.load(croppedBytes);

  assert.equal(document.getPageCount(), 2);
  assert.deepEqual(document.getPage(1).getCropBox(), {
    x: 50,
    y: 60,
    width: 280,
    height: 360,
  });
});

test("adds text at the default page position when none is selected", async () => {
  const file = await createPdf("source.pdf", 1);
  const result = await addTextToPdf(
    new Uint8Array(await file.arrayBuffer()),
    1,
    "Default placement",
  );
  assert.equal((await PDFDocument.load(result)).getPageCount(), 1);
});

test("wraps text to fit an editable text box and rejects overflowing text", async () => {
  const file = await createPdf("source.pdf", 1);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await addTextToPdf(
    bytes,
    1,
    "A longer note that should wrap inside the text box",
    { x: 36, y: 48, width: 180, height: 100 },
    16,
  );
  assert.equal((await PDFDocument.load(result)).getPageCount(), 1);
  await assert.rejects(
    () => addTextToPdf(bytes, 1, "This note will not fit", { x: 36, y: 48, width: 55, height: 35 }, 24),
    /does not fit in the box/,
  );
});

test("adds page numbers to every page", async () => {
  const file = await createPdf("source.pdf", 3);
  const result = await addPageNumbers(new Uint8Array(await file.arrayBuffer()), 7, 12);
  const document = await PDFDocument.load(result);
  assert.equal(document.getPageCount(), 3);
  assert.ok(result.length > file.size);
});

test("removes selected pages but never permits an empty PDF", async () => {
  const file = await createPdf("source.pdf", 4);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await removePdfPages(bytes, "2, 4");
  assert.equal((await PDFDocument.load(result)).getPageCount(), 2);
  await assert.rejects(() => removePdfPages(bytes, "1-4"), /keep at least one page/);
});

test("embeds a PNG image at the requested page location", async () => {
  const file = await createPdf("source.pdf", 1);
  const image = new File(
    [
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=",
        "base64",
      ),
    ],
    "pixel.png",
    { type: "image/png" },
  );
  const result = await addImageToPdf(
    new Uint8Array(await file.arrayBuffer()),
    1,
    image,
    { x: 100, y: 160 },
    24,
  );
  const document = await PDFDocument.load(result);
  assert.equal(document.getPageCount(), 1);
  assert.ok(result.length > file.size);
});
