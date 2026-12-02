// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
//Purpose: Browser-side helpers to export a dashboard chart as CSV or PDF.

type Cell = string | number | null | undefined;

export interface ChartExportData {
  title: string;
  /** ISO strings, as returned in `range` by ReportService. */
  range?: { start: string; end: string };
  columns: string[];
  rows: Cell[][];
}

// Shapes returned by ReportService
export interface BarChartData {
  labels: string[];
  values: number[];
}
export interface LinePoint {
  date: string;
  value: number | null;
  count: number;
}

// ---------------------------------------------------------------------------
// Adapters: ReportService output -> ChartExportData
// ---------------------------------------------------------------------------

export function fromBarChart(
  title: string,
  chart: BarChartData,
  labelHeader: string,
  valueHeader: string,
  range?: ChartExportData["range"],
): ChartExportData {
  return {
    title,
    range,
    columns: [labelHeader, valueHeader],
    rows: chart.labels.map((label, i) => [label, chart.values[i]]),
  };
}

export function fromLinePoints(
  title: string,
  points: LinePoint[],
  range?: ChartExportData["range"],
): ChartExportData {
  return {
    title,
    range,
    columns: ["Date", "Average minutes", "Completed visits"],
    rows: points.map((p) => [p.date, p.value, p.count]),
  };
}


//CSV

/** Builds the CSV text. Exported separately so it is easy to unit test. */
export function toCsv(data: ChartExportData): string {
  const lines = [data.columns, ...data.rows].map((row) => row.map(escapeCsvCell).join(","));
  return lines.join("\r\n");
}

export function exportChartAsCsv(data: ChartExportData, filename?: string): void {
  // The BOM makes Excel read the file as UTF-8.
  const blob = new Blob(["﻿", toCsv(data)], { type: "text/csv;charset=utf-8" });
  download(blob, filename ?? defaultFilename(data, "csv"));
}

function escapeCsvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);

  // Guard against CSV/formula injection when the file is opened in a spreadsheet.
  // Only applies to text; real numbers (including negatives) are left alone.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

//PDF

export interface PdfOptions {
  filename?: string;
  orientation?: "portrait" | "landscape";
  /** Include the underlying numbers as a table under the chart. Default true. */
  includeTable?: boolean;
}

/**
 * Exports a rendered chart as a PDF.
 * @param element the DOM node wrapping the chart (e.g. a ref to the Card / chart container)
 */
export async function exportChartAsPdf(
  element: HTMLElement,
  data: ChartExportData,
  options: PdfOptions = {},
): Promise<void> {
  const { orientation = "landscape", includeTable = true } = options;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import("jspdf"),
    import("html2canvas"),
  ]);

  const canvas = await html2canvas(element, { scale: 2, backgroundColor: "#ffffff" });
  const image = canvas.toDataURL("image/png");

  const pdf = new jsPDF({ orientation, unit: "pt", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 40;
  let y = margin;

  // Header
  pdf.setFontSize(16);
  pdf.text(data.title, margin, y + 12);
  y += 28;
  pdf.setFontSize(10);
  pdf.setTextColor(100);
  if (data.range) {
    // `end` is exclusive, so show the last included day.
    pdf.text(`Range: ${formatDay(data.range.start)} to ${formatDay(lastIncludedDay(data.range.end))}`, margin, y);
    y += 14;
  }
  pdf.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  pdf.setTextColor(0);
  y += 16;

  // Chart image, scaled to fit the page width and the remaining height
  const maxW = pageW - margin * 2;
  const maxH = pageH - y - margin;
  const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
  const imgW = canvas.width * ratio;
  const imgH = canvas.height * ratio;
  pdf.addImage(image, "PNG", margin, y, imgW, imgH);
  y += imgH + 20;

  // Simple data table (new pages as needed)
  if (includeTable && data.rows.length) {
    const colW = maxW / data.columns.length;
    const rowH = 16;

    const drawRow = (cells: Cell[], bold: boolean) => {
      if (y + rowH > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(9);
      cells.forEach((c, i) => {
        const text = c === null || c === undefined ? "-" : String(c);
        pdf.text(pdf.splitTextToSize(text, colW - 6)[0] ?? "", margin + i * colW, y);
      });
      y += rowH;
    };

    drawRow(data.columns, true);
    data.rows.forEach((r) => drawRow(r, false));
  }

  pdf.save(options.filename ?? defaultFilename(data, "pdf"));
}

//HELPERS

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function defaultFilename(data: ChartExportData, ext: "csv" | "pdf"): string {
  const slug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "chart";
  const day = data.range ? `${data.range.start.slice(0, 10)}_to_${lastIncludedDay(data.range.end)}` : new Date().toISOString().slice(0, 10);
  return `${slug}_${day}.${ext}`;
}

function lastIncludedDay(exclusiveEndIso: string): string {
  return new Date(new Date(exclusiveEndIso).getTime() - 86_400_000).toISOString().slice(0, 10);
}

function formatDay(iso: string): string {
  return iso.slice(0, 10);
}