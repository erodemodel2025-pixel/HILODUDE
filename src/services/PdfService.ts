import jsPDF from 'jspdf';
import type { Report } from '@/src/types';
import { formatShortDate } from '@/src/utils/helpers';

export const PdfService = {
  exportReport(report: Report): void {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 42;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    let y = 50;

    const addSpace = (needed: number) => {
      if (y + needed > doc.internal.pageSize.getHeight() - 48) {
        doc.addPage();
        y = 50;
      }
    };

    const writeWrapped = (text: string, size = 10.5, bold = false, color: [number, number, number] = [30, 41, 59]) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(text, width);
      addSpace(lines.length * (size + 4) + 6);
      doc.text(lines, margin, y);
      y += lines.length * (size + 3.5) + 4;
    };

    // Header bar
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 86, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('HILODUDE', margin, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Say hi to your next interview.', margin + 122, 35);
    doc.setFontSize(11);
    doc.text(`${report.userName} · ${report.goal} · ${formatShortDate(report.createdAt)} · Overall Score: ${report.overallScore}/100`, margin, 62);
    y = 114;

    writeWrapped('Skill Scores (out of 10)', 13, true, [15, 23, 42]);
    const scoreRows = [
      `Grammar: ${report.scores.grammar}   |   Vocabulary: ${report.scores.vocabulary}   |   Fluency: ${report.scores.fluency}`,
      `Clarity: ${report.scores.clarity}   |   Confidence: ${report.scores.confidence}   |   Relevance: ${report.scores.relevance}`,
      `Time Mgmt: ${report.scores.timeManagement}   |   Depth: ${report.scores.depth}${report.scores.bodyLanguage !== null ? `   |   Body Language: ${report.scores.bodyLanguage}` : ''}`,
      `Speaking Pace: ${report.wpm} WPM   |   Pauses: ${report.pauses}   |   Avg Words/Answer: ${report.avgAnswerWords}`,
    ];
    scoreRows.forEach((row) => writeWrapped(row, 10, false, [51, 65, 85]));
    y += 8;

    writeWrapped('Web Coach Summary', 13, true, [15, 23, 42]);
    writeWrapped(report.coachSummary, 10.5, false, [51, 65, 85]);
    if (report.webCoachAdvice) {
      writeWrapped(report.webCoachAdvice, 10, false, [71, 85, 105]);
    }
    y += 8;

    if (report.mistakes.length > 0) {
      writeWrapped('Sentences to Polish', 13, true, [15, 23, 42]);
      report.mistakes.forEach((m, i) => {
        writeWrapped(`${i + 1}. [${m.type}] Original: "${m.original}"`, 10, false, [190, 18, 60]);
        writeWrapped(`    Better: "${m.corrected}"`, 10, true, [13, 148, 136]);
        writeWrapped(`    Tip: ${m.explanation}`, 9.5, false, [71, 85, 105]);
        y += 2;
      });
      y += 6;
    }

    writeWrapped('Top 5 Improvement Tips', 13, true, [15, 23, 42]);
    report.tips.forEach((tip, i) => {
      writeWrapped(`${i + 1}. ${tip.title}: ${tip.detail}`, 10.5, true, [30, 41, 59]);
      writeWrapped(`    Practice: ${tip.exercise}`, 9.5, false, [71, 85, 105]);
    });

    const pageCount = doc.getNumberOfPages();
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`HILODUDE — Say hi to your next interview. · Page ${p} of ${pageCount}`, margin, doc.internal.pageSize.getHeight() - 22);
    }

    doc.save(`HILODUDE-Report-${report.userName}-${formatShortDate(report.createdAt).replace(/\s+/g, '-')}.pdf`);
  },
};
