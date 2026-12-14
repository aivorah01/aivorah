import { Platform, Share } from 'react-native';
import type { AttendanceRecord } from '../../../../services/attendanceClient';
import { attendanceRate, countAttendance, formatRate, statusLabels, totals } from './attendanceUtils';

export function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function attendanceCsv(records: AttendanceRecord[]) {
  const counts = countAttendance(records);
  const rows = [
    ['Report row', 'Date', 'Student', 'Identifier', 'Status', 'Present', 'Absent', 'Late', 'Excused', 'Recorded', 'Attendance rate'],
    ['Total', '', '', '', '', counts.present, counts.absent, counts.late, counts.excused, records.length, formatRate(attendanceRate(counts))],
    ...totals(records, (record) => record.studentId).map((row) => [
      'Student total', '', row.name, row.identifier || '', '', row.counts.present, row.counts.absent, row.counts.late,
      row.counts.excused, Object.values(row.counts).reduce((sum, count) => sum + count, 0), formatRate(row.rate),
    ]),
    ...records.map((record) => ['Record', record.date, record.name, record.identifier || '', statusLabels[record.status], '', '', '', '', '', '']),
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export async function exportAttendanceCsv(records: AttendanceRecord[], fileName: string) {
  const csv = attendanceCsv(records);
  if (Platform.OS !== 'web') {
    await Share.share({ title: fileName, message: csv });
    return;
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${fileName}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportAttendancePdf(records: AttendanceRecord[], title: string, dates: string, fileName: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  let y = 20;
  function write(text: string, fontSize = 11) {
    pdf.setFontSize(fontSize);
    const lines = pdf.splitTextToSize(text, 178) as string[];
    for (const line of lines) {
      if (y > 278) { pdf.addPage(); y = 20; }
      pdf.text(line, 16, y);
      y += fontSize >= 16 ? 8 : 6;
    }
  }
  const counts = countAttendance(records);
  write(title, 18);
  write(dates);
  write(`Present ${counts.present}  |  Absent ${counts.absent}  |  Late ${counts.late}  |  Excused ${counts.excused}`);
  write(`Attendance rate ${formatRate(attendanceRate(counts))} from ${records.length} records`);
  write('Late counts as half. Excused records are excluded from the rate.');
  y += 4;
  write('Student totals', 14);
  for (const row of totals(records, (record) => record.studentId)) {
    write(`${row.name}: ${formatRate(row.rate)} (P ${row.counts.present}, A ${row.counts.absent}, L ${row.counts.late}, E ${row.counts.excused})`);
  }
  y += 4;
  write('Daily records', 14);
  for (const record of records) write(`${record.date}  |  ${record.name}  |  ${statusLabels[record.status]}`);
  pdf.save(`${fileName}.pdf`);
}
