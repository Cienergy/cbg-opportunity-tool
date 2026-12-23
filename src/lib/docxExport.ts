/** Minimal Word document writer. Uses stored ZIP entries so the browser needs no extra library. */

export type DocRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
};

export type DocBlock =
  | { kind: "title"; text: string }
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "p"; text: string }
  | { kind: "rich"; runs: DocRun[] }
  | { kind: "bullet"; runs: DocRun[] }
  | { kind: "note"; text: string }
  | { kind: "toc"; items: { text: string; indent?: boolean }[] }
  | { kind: "pagebreak" }
  | { kind: "table"; headers: string[]; rows: string[][]; look?: "grid" | "finance" }
  | {
      kind: "image";
      key: string;
      bytes: Uint8Array;
      width: number;
      height: number;
      alt: string;
    };

export type DocAssets = {
  headerCienergy?: Uint8Array;
  headerPartner?: Uint8Array;
  dateLabel?: string;
};

const BODY_FONT = "Avenir Next LT Pro";
const TITLE_FONT = "Aptos Display";
const CONTENT_DXA = 9180;
const MAP_WIDTH_EMU = 5_760_720;
const PARTNER_CX = 1_156_970;
const PARTNER_CY = 330_200;
const CIENERGY_CX = 902_336;
const CIENERGY_CY = 355_616;

function xml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fonts(name: string) {
  return `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`;
}

function runXml(run: DocRun, opts?: { size?: number; color?: string; font?: string }) {
  const size = opts?.size;
  const props = [
    fonts(opts?.font || BODY_FONT),
    run.bold ? "<w:b/><w:bCs/>" : "",
    run.italic ? "<w:i/><w:iCs/>" : "",
    opts?.color ? `<w:color w:val="${opts.color}"/>` : "",
    size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : "",
  ].join("");
  return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${xml(run.text)}</w:t></w:r>`;
}

function paragraphXml(
  runs: DocRun[],
  opts?: {
    style?: string;
    align?: "both" | "center" | "left" | "right";
    before?: number;
    after?: number;
    line?: number;
    size?: number;
    color?: string;
    font?: string;
    borderBottom?: boolean;
  }
) {
  const spacing = `<w:spacing w:before="${opts?.before ?? 0}" w:after="${opts?.after ?? 160}" w:line="${opts?.line ?? 360}" w:lineRule="auto"/>`;
  const align = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const border = opts?.borderBottom
    ? `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>`
    : "";
  const style = opts?.style ? `<w:pStyle w:val="${opts.style}"/>` : "";
  const body = runs.map((run) => runXml(run, { size: opts?.size, color: opts?.color, font: opts?.font })).join("");
  return `<w:p><w:pPr>${style}${border}${spacing}${align}</w:pPr>${body}</w:p>`;
}

function drawingRun(opts: {
  relId: string;
  docId: number;
  name: string;
  alt: string;
  widthEmu: number;
  heightEmu: number;
}) {
  return `<w:r><w:drawing>
    <wp:inline distT="0" distB="0" distL="0" distR="0">
      <wp:extent cx="${opts.widthEmu}" cy="${opts.heightEmu}"/>
      <wp:docPr id="${opts.docId}" name="${xml(opts.name)}" descr="${xml(opts.alt)}"/>
      <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:nvPicPr>
              <pic:cNvPr id="${opts.docId}" name="${xml(opts.name)}"/>
              <pic:cNvPicPr/>
            </pic:nvPicPr>
            <pic:blipFill>
              <a:blip r:embed="${opts.relId}"/>
              <a:stretch><a:fillRect/></a:stretch>
            </pic:blipFill>
            <pic:spPr>
              <a:xfrm>
                <a:off x="0" y="0"/>
                <a:ext cx="${opts.widthEmu}" cy="${opts.heightEmu}"/>
              </a:xfrm>
              <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
            </pic:spPr>
          </pic:pic>
        </a:graphicData>
      </a:graphic>
    </wp:inline>
  </w:drawing></w:r>`;
}

type EmbeddedImage = {
  key: string;
  relId: string;
  file: string;
  bytes: Uint8Array;
  width: number;
  height: number;
  contentType: "png" | "jpeg";
};

function collectImages(blocks: DocBlock[], assets: DocAssets) {
  const images: EmbeddedImage[] = [];
  if (assets.headerPartner && assets.headerPartner.length > 0) {
    images.push({
      key: "header-partner",
      relId: "rIdH1",
      file: "header-enerviatech.jpg",
      bytes: assets.headerPartner,
      width: 414,
      height: 118,
      contentType: "jpeg",
    });
  }
  if (assets.headerCienergy && assets.headerCienergy.length > 0) {
    images.push({
      key: "header-cienergy",
      relId: "rIdH2",
      file: "header-cienergy.png",
      bytes: assets.headerCienergy,
      width: 1056,
      height: 304,
      contentType: "png",
    });
  }
  let next = 6;
  for (const block of blocks) {
    if (block.kind !== "image" || images.some((image) => image.key === block.key)) continue;
    images.push({
      key: block.key,
      relId: `rId${next}`,
      file: `${block.key.replace(/[^\w.-]+/g, "_")}.png`,
      bytes: block.bytes,
      width: block.width,
      height: block.height,
      contentType: "png",
    });
    next += 1;
  }
  return images;
}

function cell(
  text: string,
  opts: { header: boolean; finance: boolean; emphasis: boolean; width: number; align: "left" | "center" }
) {
  const fill = opts.header
    ? opts.finance
      ? "1F497D"
      : "DAE9F7"
    : opts.emphasis
      ? "C5D9F1"
      : "FFFFFF";
  const color = opts.header && opts.finance ? "FFFFFF" : "000000";
  const bold = opts.header || opts.emphasis;
  const size = opts.finance ? 22 : 22;
  const border = opts.finance
    ? `<w:tcBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>
      </w:tcBorders>`
    : "";
  return `<w:tc><w:tcPr><w:tcW w:w="${opts.width}" w:type="dxa"/>${border}<w:shd w:val="clear" w:fill="${fill}"/><w:vAlign w:val="center"/><w:tcMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="${opts.align}"/></w:pPr>${runXml({ text, bold }, { size, color })}</w:p></w:tc>`;
}

function columnWidths(count: number, finance: boolean) {
  if (finance && count === 7) return [700, 2500, 1100, 1200, 1280, 1200, 1200];
  if (finance && count === 5) return [700, 3180, 1500, 1900, 1900];
  if (count === 2) return [3200, 5980];
  const width = Math.floor(CONTENT_DXA / Math.max(count, 1));
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? CONTENT_DXA - width * (count - 1) : width));
}

function table(headers: string[], rows: string[][], look: "grid" | "finance") {
  const finance = look === "finance";
  const widths = columnWidths(headers.length, finance);
  const gridBorders = finance
    ? ""
    : `<w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>
      </w:tblBorders>`;
  const head = `<w:tr>${headers
    .map((header, index) =>
      cell(header, {
        header: true,
        finance,
        emphasis: false,
        width: widths[index] ?? 1200,
        align: finance ? "center" : "left",
      })
    )
    .join("")}</w:tr>`;
  const body = rows
    .map((row) => {
      const emphasis = finance && /^\d+$/.test(row[0] ?? "");
      return `<w:tr>${headers
        .map((_, index) =>
          cell(row[index] ?? "", {
            header: false,
            finance,
            emphasis,
            width: widths[index] ?? 1200,
            align: finance ? (index <= 1 ? "left" : "center") : index === 0 ? "left" : "left",
          })
        )
        .join("")}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${CONTENT_DXA}" w:type="dxa"/>${gridBorders}<w:tblLook w:val="04A0"/></w:tblPr>${head}${body}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/></w:pPr></w:p>`;
}

function tocXml(items: { text: string; indent?: boolean }[]) {
  return items
    .map((item) => {
      const hanging = item.indent ? `<w:ind w:left="720" w:hanging="360"/>` : `<w:ind w:left="360" w:hanging="360"/>`;
      return `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${CONTENT_DXA}"/></w:tabs>${hanging}<w:spacing w:before="60" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>${runXml({ text: item.text }, { size: 22 })}<w:r>${fonts(BODY_FONT)}<w:sz w:val="22"/><w:tab/></w:r></w:p>`;
    })
    .join("");
}

function documentXml(blocks: DocBlock[], images: EmbeddedImage[]) {
  let docId = 10;
  const body = blocks
    .map((block) => {
      if (block.kind === "title") {
        const title = paragraphXml([{ text: "Compressed Biogas (CBG) Plant Feasibility" }], {
          style: "Heading1",
          align: "center",
          before: 80,
          after: 0,
          line: 276,
          size: 40,
          color: "0F4761",
          font: TITLE_FONT,
        });
        const subtitle = paragraphXml([{ text: "Report" }], {
          style: "Heading1",
          align: "center",
          before: 0,
          after: 120,
          line: 276,
          size: 40,
          color: "0F4761",
          font: TITLE_FONT,
          borderBottom: true,
        });
        return `${title}${subtitle}`;
      }
      if (block.kind === "h1") {
        return paragraphXml([{ text: block.text, bold: true }], {
          style: "Heading2",
          align: "left",
          before: 320,
          after: 80,
          line: 276,
          size: 32,
          color: "0F4761",
          font: TITLE_FONT,
        });
      }
      if (block.kind === "h2") {
        return paragraphXml([{ text: block.text, bold: true }], {
          align: "both",
          before: 160,
          after: 80,
          line: 360,
          size: 24,
        });
      }
      if (block.kind === "p") {
        return paragraphXml([{ text: block.text }], { align: "both", before: 0, after: 160, line: 360, size: 24 });
      }
      if (block.kind === "rich") {
        return paragraphXml(block.runs, { align: "both", before: 0, after: 160, line: 360, size: 24 });
      }
      if (block.kind === "bullet") {
        return `<w:p><w:pPr><w:ind w:left="720" w:hanging="360"/><w:spacing w:before="40" w:after="80" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr>${runXml({ text: "•  " }, { size: 24 })}${block.runs.map((run) => runXml(run, { size: 24 })).join("")}</w:p>`;
      }
      if (block.kind === "note") {
        return paragraphXml([{ text: block.text, italic: true }], {
          align: "left",
          before: 40,
          after: 60,
          line: 276,
          size: 20,
        });
      }
      if (block.kind === "toc") return tocXml(block.items);
      if (block.kind === "pagebreak") return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
      if (block.kind === "image") {
        const image = images.find((item) => item.key === block.key);
        if (!image) return "";
        docId += 1;
        const widthEmu = MAP_WIDTH_EMU;
        const heightEmu = Math.round((widthEmu * block.height) / Math.max(block.width, 1));
        return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="80"/></w:pPr>${drawingRun({
          relId: image.relId,
          docId,
          name: image.file,
          alt: block.alt,
          widthEmu,
          heightEmu,
        })}</w:p>`;
      }
      return table(block.headers, block.rows, block.look ?? "grid");
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1710" w:right="1530" w:bottom="900" w:left="1530" w:header="720" w:footer="264" w:gutter="0"/><w:cols w:space="720"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body>
</w:document>`;
}

function headerXml(images: EmbeddedImage[], dateLabel: string) {
  const partner = images.find((image) => image.key === "header-partner");
  const cienergy = images.find((image) => image.key === "header-cienergy");
  const logos = [
    partner
      ? drawingRun({
          relId: partner.relId,
          docId: 1,
          name: "Enerviatech",
          alt: "Enerviatech",
          widthEmu: PARTNER_CX,
          heightEmu: PARTNER_CY,
        })
      : "",
    `<w:r><w:t xml:space="preserve">  </w:t></w:r>`,
    cienergy
      ? drawingRun({
          relId: cienergy.relId,
          docId: 2,
          name: "Cienergy",
          alt: "Cienergy",
          widthEmu: CIENERGY_CX,
          heightEmu: CIENERGY_CY,
        })
      : "",
  ].join("");
  const italic = `<w:rPr>${fonts(BODY_FONT)}<w:i/><w:iCs/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>`;
  const noBorder = `<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="${CONTENT_DXA}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="nil"/><w:left w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="5200"/><w:gridCol w:w="3980"/></w:tblGrid>
    <w:tr>
      <w:tc>
        <w:tcPr><w:tcW w:w="5200" w:type="dxa"/>${noBorder}<w:vAlign w:val="center"/></w:tcPr>
        <w:p><w:pPr><w:pStyle w:val="Header"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${italic}<w:t>Confidential Document</w:t></w:r></w:p>
        <w:p><w:pPr><w:pStyle w:val="Header"/><w:spacing w:after="60" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${italic}<w:t>${xml(dateLabel)}</w:t></w:r></w:p>
      </w:tc>
      <w:tc>
        <w:tcPr><w:tcW w:w="3980" w:type="dxa"/>${noBorder}<w:vAlign w:val="center"/></w:tcPr>
        <w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="right"/><w:spacing w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>${logos}</w:p>
      </w:tc>
    </w:tr>
  </w:tbl>
  <w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>
</w:hdr>`;
}

const FOOTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:pStyle w:val="Footer"/><w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="D9D9D9"/></w:pBdr><w:jc w:val="right"/><w:spacing w:before="60" w:after="0"/></w:pPr>
    <w:r><w:rPr>${fonts(BODY_FONT)}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r><w:rPr>${fonts(BODY_FONT)}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve"> | </w:t></w:r>
    <w:r><w:rPr>${fonts(BODY_FONT)}<w:color w:val="7F7F7F"/><w:spacing w:val="60"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>Page</w:t></w:r>
  </w:p>
</w:ftr>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr>${fonts(BODY_FONT)}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="278" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="120"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${fonts(TITLE_FONT)}<w:color w:val="0F4761"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr>${fonts(TITLE_FONT)}<w:b/><w:color w:val="0F4761"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style>
</w:styles>`;

const FONT_TABLE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="Avenir Next LT Pro"><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font>
  <w:font w:name="Aptos Display"><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font>
</w:fonts>`;

const SETTINGS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:zoom w:percent="90"/>
  <w:defaultTabStop w:val="720"/>
  <w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>
</w:settings>`;

function contentTypes(images: EmbeddedImage[]) {
  const png = images.some((image) => image.contentType === "png") ? `<Default Extension="png" ContentType="image/png"/>` : "";
  const jpeg = images.some((image) => image.contentType === "jpeg")
    ? `<Default Extension="jpg" ContentType="image/jpeg"/>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${png}
  ${jpeg}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;
}

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

function docRels(images: EmbeddedImage[]) {
  const bodyImages = images
    .filter((image) => !image.key.startsWith("header-"))
    .map(
      (image) =>
        `<Relationship Id="${image.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${image.file}"/>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>
  ${bodyImages}
</Relationships>`;
}

function headerRels(images: EmbeddedImage[]) {
  const rels = images
    .filter((image) => image.key.startsWith("header-"))
    .map(
      (image) =>
        `<Relationship Id="${image.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${image.file}"/>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
}

function writeU32(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
  target[offset + 3] = (value >>> 24) & 255;
}

function zipStore(files: { name: string; data: Uint8Array }[]) {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = file.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    local.set([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0);
    writeU32(local, 14, crc);
    writeU32(local, 18, data.length);
    writeU32(local, 22, data.length);
    writeU16(local, 26, name.length);
    local.set(name, 30);
    local.set(data, 30 + name.length);

    const central = new Uint8Array(46 + name.length);
    central.set([0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0);
    writeU32(central, 16, crc);
    writeU32(central, 20, data.length);
    writeU32(central, 24, data.length);
    writeU16(central, 28, name.length);
    writeU32(central, 42, offset);
    central.set(name, 46);

    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  end.set([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0], 0);
  writeU16(end, 8, files.length);
  writeU16(end, 10, files.length);
  writeU32(end, 12, centralSize);
  writeU32(end, 16, offset);

  const out = new Uint8Array(offset + centralSize + end.length);
  let cursor = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

function reportDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("day")}-${pick("month")}-${pick("year")}`;
}

export function buildDocx(blocks: DocBlock[], assets: DocAssets = {}) {
  const encoder = new TextEncoder();
  const images = collectImages(blocks, assets);
  const dateLabel = assets.dateLabel || reportDate();
  const files: { name: string; data: Uint8Array }[] = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes(images)) },
    { name: "_rels/.rels", data: encoder.encode(RELS) },
    { name: "word/document.xml", data: encoder.encode(documentXml(blocks, images)) },
    { name: "word/styles.xml", data: encoder.encode(STYLES) },
    { name: "word/settings.xml", data: encoder.encode(SETTINGS) },
    { name: "word/fontTable.xml", data: encoder.encode(FONT_TABLE) },
    { name: "word/header1.xml", data: encoder.encode(headerXml(images, dateLabel)) },
    { name: "word/footer1.xml", data: encoder.encode(FOOTER) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(docRels(images)) },
    { name: "word/_rels/header1.xml.rels", data: encoder.encode(headerRels(images)) },
  ];
  for (const image of images) files.push({ name: `word/media/${image.file}`, data: image.bytes });
  return zipStore(files);
}

async function loadAsset(path: string) {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
    if (!response.ok) return undefined;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}

export async function downloadDocx(filename: string, blocks: DocBlock[]) {
  const [headerCienergy, headerPartner] = await Promise.all([
    loadAsset("dpr-header-cienergy.png"),
    loadAsset("dpr-header-enerviatech.jpg"),
  ]);
  const bytes = buildDocx(blocks, { headerCienergy, headerPartner, dateLabel: reportDate() });
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
