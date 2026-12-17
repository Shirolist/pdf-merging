import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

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

function bytesOf(fileOrBytes) {
  if (fileOrBytes instanceof Uint8Array) return fileOrBytes;
  if (fileOrBytes instanceof ArrayBuffer) return new Uint8Array(fileOrBytes);
  return fileOrBytes.arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

function pageAt(document, pageNumber) {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > document.getPageCount()) {
    throw new Error(`Page ${pageNumber} is outside this PDF.`);
  }
  return document.getPage(pageNumber - 1);
}

export { parsePageRanges };

function wrapText(text, font, fontSize, maxWidth) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        const next = line + character;
        if (font.widthOfTextAtSize(next, fontSize) > maxWidth && line) {
          lines.push(line);
          line = character;
        } else {
          line = next;
        }
      }
    }
    lines.push(line);
  }
  return lines;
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
  const source = await PDFDocument.load(await bytesOf(file));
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

  const output = await PDFDocument.load(await bytesOf(file));
  for (const page of output.getPages()) {
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }

  return {
    bytes: await output.save(),
    filename: `${baseName(file.name)}-rotated.pdf`,
  };
}

export async function addTextToPdf(bytes, pageNumber, text, position = null, fontSize = 18) {
  const value = text.trim();
  if (!value) throw new Error("Enter some text to add.");
  if (!Number.isFinite(fontSize) || fontSize < 6 || fontSize > 96) {
    throw new Error("Text size must be between 6 and 96 points.");
  }

  const document = await PDFDocument.load(bytes);
  const page = pageAt(document, pageNumber);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const placement = position ?? {
    x: 36,
    y: 48,
    width: page.getWidth() - 72,
    height: page.getHeight() - 96,
  };
  if (Number.isFinite(placement.width) && Number.isFinite(placement.height)) {
    const padding = 8;
    const maxWidth = placement.width - padding * 2;
    const lineHeight = fontSize * 1.25;
    const lines = wrapText(value, font, fontSize, maxWidth);
    if (lines.length * lineHeight + padding > placement.height) {
      throw new Error("Text does not fit in the box. Resize the box or reduce the text size.");
    }
    const firstLineY = placement.y + placement.height - padding - fontSize;
    lines.forEach((line, index) => {
      if (line) {
        page.drawText(line, {
          x: placement.x + padding,
          y: firstLineY - index * lineHeight,
          size: fontSize,
          font,
          color: rgb(0.12, 0.18, 0.14),
        });
      }
    });
  } else {
    page.drawText(value, {
      x: placement.x,
      y: placement.y,
      size: fontSize,
      font,
      color: rgb(0.12, 0.18, 0.14),
    });
  }
  return document.save();
}

export async function cropPdfPage(bytes, pageNumber, selection) {
  const document = await PDFDocument.load(bytes);
  const page = pageAt(document, pageNumber);
  const { x, y, width, height } = selection;
  const current = page.getCropBox();
  const left = Math.max(current.x, Math.min(x, x + width));
  const bottom = Math.max(current.y, Math.min(y, y + height));
  const right = Math.min(current.x + current.width, Math.max(x, x + width));
  const top = Math.min(current.y + current.height, Math.max(y, y + height));

  if (right - left < 8 || top - bottom < 8) {
    throw new Error("Select a larger area inside the page to crop.");
  }

  page.setCropBox(left, bottom, right - left, top - bottom);
  return document.save();
}

export async function addPageNumbers(bytes, startNumber = 1, fontSize = 10) {
  if (!Number.isInteger(startNumber) || startNumber < 1) {
    throw new Error("Start page number must be a positive whole number.");
  }
  if (!Number.isFinite(fontSize) || fontSize < 6 || fontSize > 36) {
    throw new Error("Page number size must be between 6 and 36 points.");
  }

  const document = await PDFDocument.load(bytes);
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.getPages().forEach((page, index) => {
    const { width } = page.getSize();
    const label = String(startNumber + index);
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    page.drawText(label, {
      x: (width - textWidth) / 2,
      y: 20,
      size: fontSize,
      font,
      color: rgb(0.25, 0.28, 0.25),
    });
  });
  return document.save();
}

export async function removePdfPages(bytes, ranges) {
  const document = await PDFDocument.load(bytes);
  const pages = parsePageRanges(ranges, document.getPageCount());
  if (pages.length === document.getPageCount()) {
    throw new Error("A PDF must keep at least one page.");
  }
  pages.sort((left, right) => right - left);
  pages.forEach((index) => document.removePage(index));
  return document.save();
}

export async function addImageToPdf(bytes, pageNumber, imageFile, position, width = 140) {
  if (!imageFile || !["image/png", "image/jpeg"].includes(imageFile.type)) {
    throw new Error("Choose a PNG or JPEG image.");
  }
  if (!Number.isFinite(width) || width < 16 || width > 1000) {
    throw new Error("Image width must be between 16 and 1000 points.");
  }

  const document = await PDFDocument.load(bytes);
  const page = pageAt(document, pageNumber);
  const imageBytes = new Uint8Array(await imageFile.arrayBuffer());
  const image =
    imageFile.type === "image/png"
      ? await document.embedPng(imageBytes)
      : await document.embedJpg(imageBytes);
  const dimensions = image.scale(width / image.width);
  page.drawImage(image, {
    x: position.x,
    y: position.y,
    width: dimensions.width,
    height: dimensions.height,
  });
  return document.save();
}
