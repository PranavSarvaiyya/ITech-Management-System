const crypto = require('crypto');
const Topic = require('../models/Topic');
const StudentTopicProgress = require('../models/StudentTopicProgress');
const StaffStudentAssignment = require('../models/StaffStudentAssignment');
const TopicStaffAssignment = require('../models/TopicStaffAssignment');
const Certificate = require('../models/Certificate');
const { recalculateStudentFee } = require('./unlockEngine');

function generateCertificateNumber(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CERT-${y}${m}${d}-${rand}`;
}

async function checkCertificateEligibility(organizationId, studentId, courseId) {
  const [feeSummary, topics, progressRows, directStaff, topicStaff, existingCertificate] =
    await Promise.all([
      recalculateStudentFee(organizationId, studentId, courseId),
      Topic.find({ organizationId, courseId, isActive: true }).select('_id name').lean(),
      StudentTopicProgress.find({ organizationId, studentId, courseId })
        .select('topicId status')
        .lean(),
      StaffStudentAssignment.find({ organizationId, studentId, isActive: true })
        .select('staffId')
        .lean(),
      TopicStaffAssignment.find({ organizationId, studentId, courseId, isActive: true })
        .select('staffId')
        .lean(),
      Certificate.findOne({ organizationId, studentId, courseId }).lean(),
    ]);

  const feePaid = Boolean(
    feeSummary && (feeSummary.status === 'paid' || Number(feeSummary.balance || 0) <= 0)
  );

  const progressMap = new Map(progressRows.map((p) => [String(p.topicId), p.status]));
  const totalTopicsCount = topics.length;
  const completedTopicsCount = topics.filter(
    (t) => progressMap.get(String(t._id)) === 'completed'
  ).length;
  const courseCompleted = totalTopicsCount > 0 && completedTopicsCount === totalTopicsCount;

  const staffIdSet = new Set();
  for (const row of directStaff) {
    if (row.staffId) staffIdSet.add(String(row.staffId));
  }
  for (const row of topicStaff) {
    if (row.staffId) staffIdSet.add(String(row.staffId));
  }

  return {
    eligible: feePaid && courseCompleted,
    feePaid,
    courseCompleted,
    completedTopicsCount,
    totalTopicsCount,
    feeSummary,
    assignedStaffIds: [...staffIdSet],
    existingCertificate,
  };
}

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildCertificatePdfBuffer(cert) {
  const issuedDate = new Date(cert.approvedAt || cert.updatedAt || Date.now()).toLocaleDateString(
    'en-IN',
    { dateStyle: 'long' }
  );

  const commands = [];
  const addText = (x, y, size, text, bold = false) => {
    const font = bold ? '/F2' : '/F1';
    commands.push(`BT ${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET`);
  };

  // Landscape A4: 842 x 595
  commands.push('2 w');
  commands.push('36 36 770 523 re S');
  commands.push('0.8 w');
  commands.push('46 46 750 503 re S');

  addText(80, 495, 16, cert.instituteName || 'I-Tech Management System', true);
  addText(80, 455, 28, 'CERTIFICATE OF COMPLETION', true);
  commands.push('80 440 m 760 440 l S');

  addText(80, 395, 13, 'This is proudly presented to', false);
  addText(80, 360, 24, cert.studentName || 'Student', true);
  addText(80, 320, 13, 'for successfully completing all required modules of the course', false);
  addText(80, 285, 20, cert.courseTitle || 'Course', true);

  commands.push('80 245 m 760 245 l S');

  addText(80, 205, 11, `Certificate No: ${cert.certificateNumber || 'PENDING'}`, true);
  addText(80, 185, 11, `Issued On: ${issuedDate}`, false);
  addText(80, 165, 11, `Modules Completed: ${cert.completedTopicsCount || 0} / ${cert.totalTopicsCount || 0}`, false);

  addText(530, 185, 11, 'Authorized & Verified', true);
  addText(530, 165, 10, `Approved By: ${cert.approvedByRole === 'staff' ? 'Assigned Staff' : 'Super Admin'}`, false);

  addText(80, 80, 9, 'System-verified digital certificate issued by I-Tech Management System.');

  const streamContent = commands.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

module.exports = {
  generateCertificateNumber,
  checkCertificateEligibility,
  buildCertificatePdfBuffer,
};
