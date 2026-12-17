import { PDFDocument, degrees } from "pdf-lib";

function baseName(filename) {
  return filename.replace(/\.pdf$/i, "");
}

function parsePageRanges(value, pageCount) {
  const pages = [];
  const seen = new Set();
  const parts = value.split(",").map((part) => part.trim());

  if (!value.trim() || parts.some((part) => !part)) {
    throw new Error("Enter page numbers or ranges, such as 1-3, 5.");
  }

  for (const part of parts) {
    const match = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) {
      throw new Error(`“${part}” is not a valid page number or range.`);
    }

    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > pageCount) {
      throw new Error(`Page range “${part}” is outside this PDF (1–${pageCount}).`);
    }

    for (let page = first; page <= last; page += 1) {
      if (seen.has(page)) {
        throw new Error(`Page ${page} is included more than once.`);
      }
      seen.add(page);
      pages.push(page - 1);
    }
  }

  return pages;
}

export async function mergePdfFiles(files) {
  if (files.length < 2) {
    throw new Error("Choose at least two PDFs to merge.");
  }

  const output = await PDFDocument.create();
  for (const file of files) {
    const source = await PDFDocument.load(await file.arrayBuffer());
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }

  return {
    bytes: await output.save(),
    filename: `${baseName(files[0].name)}-merged.pdf`,
  };
}

export async function extractPdfPages(file, ranges) {
  const source = await PDFDocument.load(await file.arrayBuffer());
  const pageIndices = parsePageRanges(ranges, source.getPageCount());
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, pageIndices);
  pages.forEach((page) => output.addPage(page));

  return {
    bytes: await output.save(),
    filename: `${baseName(file.name)}-pages.pdf`,
  };
}

export async function rotatePdfFile(file, angle) {
  if (![90, 180, 270].includes(angle)) {
    throw new Error("Choose a rotation of 90, 180, or 270 degrees.");
  }

  const output = await PDFDocument.load(await file.arrayBuffer());
  for (const page of output.getPages()) {
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }

  return {
    bytes: await output.save(),
    filename: `${baseName(file.name)}-rotated.pdf`,
  };
}
