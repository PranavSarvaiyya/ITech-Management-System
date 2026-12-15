import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Generate and download a clean PDF analysis report for a single student.
 */
export function downloadStudentReportPdf(st) {
  const doc = new jsPDF();
  const safeName = (st.name || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59);
  doc.text('Student Analysis Report', 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 24);

  autoTable(doc, {
    startY: 30,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['Field', 'Details']],
    body: [
      ['Student Name', st.name || '-'],
      ['Email', st.email || '-'],
      ['Phone', st.phone || '-'],
      ['Status', st.status || '-'],
      ['Enrolled Courses', st.enrolledCourses || '-'],
      ['Assigned Staff', st.assignedStaff || '-'],
      [
        'Topic Progress',
        `${st.completedTopics}/${st.totalTopics} completed (${st.completionPercent}%)`,
      ],
      ['Leaves', `${st.leaveApproved} approved / ${st.leaveTotal} total`],
    ],
  });

  const topicRows =
    st.topicDetails && st.topicDetails.length > 0
      ? st.topicDetails.map((t) => [
          t.courseTitle || '-',
          t.topicName || '-',
          t.assignedTrainers || '-',
          (t.status || 'not_started').replace('_', ' '),
          t.completedAt ? new Date(t.completedAt).toLocaleDateString('en-IN') : '-',
          t.updatedBy || '-',
        ])
      : [['-', 'No syllabus topics found', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 10,
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Course', 'Topic', 'Trainer(s)', 'Status', 'Completed Date', 'Updated By']],
    body: topicRows,
  });

  doc.save(`student-report-${safeName}.pdf`);
}

/**
 * Generate and download a clean PDF progress analysis report for a single staff member.
 */
export function downloadStaffReportPdf(st) {
  const doc = new jsPDF();
  const safeName = (st.name || 'staff').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59);
  doc.text('Staff Progress Analysis Report', 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 24);

  autoTable(doc, {
    startY: 30,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['Field', 'Details']],
    body: [
      ['Staff Name', st.name || '-'],
      ['Email', st.email || '-'],
      ['Phone', st.phone || '-'],
      ['Specialization', st.specialization || '-'],
      ['Status', st.status || '-'],
      ['Assigned Students', String(st.assignedStudentsCount ?? 0)],
      [
        'Assigned Topics Progress',
        `${st.completedTopics}/${st.totalAssignedTopics} completed (${st.completionPercent}%)`,
      ],
      [
        'Attendance / Net Work',
        `${st.attendanceDays} day(s) | ${Math.floor((st.totalNetWorkMinutes || 0) / 60)}h ${(st.totalNetWorkMinutes || 0) % 60}m`,
      ],
      ['Leaves', `${st.leaveApproved} approved / ${st.leaveTotal} total`],
    ],
  });

  const topicRows =
    st.topicDetails && st.topicDetails.length > 0
      ? st.topicDetails.map((t) => [
          t.studentName || '-',
          t.courseTitle || '-',
          t.topicName || '-',
          (t.status || 'not_started').replace('_', ' '),
          t.completedAt ? new Date(t.completedAt).toLocaleDateString('en-IN') : '-',
          t.remarks || '-',
        ])
      : [['-', '-', 'No topic assignments yet', '-', '-', '-']];

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 10,
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Student', 'Course', 'Topic', 'Status', 'Completed Date', 'Remarks']],
    body: topicRows,
  });

  doc.save(`staff-report-${safeName}.pdf`);
}
