import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface PdfExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  columns: string[];
  rows: (string | number)[][];
}

export function exportTableToPdf(options: PdfExportOptions) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.setTextColor(24, 77, 71);
  doc.text(options.title, 14, 15);

  doc.setFontSize(10);
  doc.setTextColor(80);
  if (options.subtitle) {
    doc.text(options.subtitle, 14, 22);
  }
  doc.text(`Dijana: ${new Date().toLocaleString('ms-MY')}`, 14, options.subtitle ? 27 : 22);

  autoTable(doc, {
    head: [options.columns],
    body: options.rows,
    startY: options.subtitle ? 32 : 28,
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [24, 77, 71], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 250, 249] },
    margin: { left: 14, right: 14 },
  });

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
