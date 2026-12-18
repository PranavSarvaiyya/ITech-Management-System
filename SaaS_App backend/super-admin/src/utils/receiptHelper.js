const crypto = require('crypto');
const FeeReceipt = require('../models/FeeReceipt');
const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');
const Organization = require('../models/Organization');
const { recalculateStudentFee } = require('./unlockEngine');

function generateReceiptNumber(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RCPT-${y}${m}${d}-${rand}`;
}

async function ensureReceiptForTransaction(transaction, feeSummary = null, issuedBy = null) {
  if (!transaction || transaction.status !== 'success') return null;

  const existing = await FeeReceipt.findOne({ transactionId: transaction._id }).lean();
  if (existing) return existing;

  const [student, course, org, summary] = await Promise.all([
    StudentProfile.findById(transaction.studentId).populate('userId', 'name email').lean(),
    Course.findById(transaction.courseId).select('title').lean(),
    Organization.findById(transaction.organizationId).select('name').lean(),
    feeSummary
      ? Promise.resolve(feeSummary)
      : recalculateStudentFee(transaction.organizationId, transaction.studentId, transaction.courseId),
  ]);

  const issuedAt = transaction.paidAt || transaction.createdAt || new Date();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const receiptNumber = generateReceiptNumber(new Date(issuedAt));
    try {
      const created = await FeeReceipt.create({
        organizationId: transaction.organizationId,
        receiptNumber,
        transactionId: transaction._id,
        orderId: transaction.orderId || null,
        studentId: transaction.studentId,
        courseId: transaction.courseId,
        instituteName: org?.name || 'I-Tech Management System',
        studentName: student?.userId?.name || 'Student',
        studentEmail: student?.userId?.email || '',
        studentPhone: student?.phone || '',
        courseTitle: course?.title || 'Course',
        amountPaid: Number(transaction.amount || 0),
        currency: transaction.currency || 'INR',
        paymentMode: transaction.paymentMode || transaction.paymentMethod || 'online',
        transactionRef: transaction.gatewayPaymentId || transaction.gatewayOrderId || '',
        feeSnapshot: {
          originalFee: Number(summary?.originalFee || 0),
          discountAmount: Number(summary?.discountAmount || 0),
          finalPayable: Number(summary?.finalPayable || 0),
          totalPaidTillDate: Number(summary?.amountPaid || 0),
          balanceAfterPayment: Number(summary?.balance || 0),
        },
        issuedAt,
        issuedBy: issuedBy || transaction.verifiedBy || null,
      });
      return created.toObject();
    } catch (err) {
      if (err && err.code === 11000) {
        const raced = await FeeReceipt.findOne({ transactionId: transaction._id }).lean();
        if (raced) return raced;
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed to generate unique receipt number');
}

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildReceiptPdfBuffer(receipt) {
  const currency = receipt.currency || 'INR';
  const formatMoney = (val) => `${currency} ${Number(val || 0).toFixed(2)}`;
  const issuedDate = new Date(receipt.issuedAt || Date.now()).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const snap = receipt.feeSnapshot || {};

  const commands = [];
  const addText = (x, y, size, text, bold = false) => {
    const font = bold ? '/F2' : '/F1';
    commands.push(`BT ${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET`);
  };
  const addLine = (x1, y1, x2, y2) => {
    commands.push(`${x1} ${y1} m ${x2} ${y2} l S`);
  };

  commands.push('0.8 w');
  addText(50, 780, 18, receipt.instituteName || 'I-Tech Management System', true);
  addText(50, 760, 12, 'OFFICIAL FEE PAYMENT RECEIPT', true);
  addLine(50, 748, 545, 748);

  addText(50, 725, 11, `Receipt No: ${receipt.receiptNumber}`, true);
  addText(340, 725, 10, `Issued On: ${issuedDate}`, false);

  addText(50, 695, 11, 'Student Details', true);
  addText(50, 678, 10, `Name: ${receipt.studentName || 'N/A'}`);
  addText(50, 663, 10, `Email: ${receipt.studentEmail || 'N/A'}`);
  addText(50, 648, 10, `Phone: ${receipt.studentPhone || 'N/A'}`);

  addText(340, 695, 11, 'Payment Details', true);
  addText(340, 678, 10, `Course: ${receipt.courseTitle || 'N/A'}`);
  addText(340, 663, 10, `Mode: ${String(receipt.paymentMode || 'online').toUpperCase()}`);
  addText(340, 648, 10, `Ref ID: ${receipt.transactionRef || 'N/A'}`);

  addLine(50, 628, 545, 628);

  addText(50, 605, 12, 'Amount Paid This Transaction:', true);
  addText(360, 605, 12, formatMoney(receipt.amountPaid), true);

  addLine(50, 592, 545, 592);

  addText(50, 565, 11, 'Fee Summary', true);
  addText(50, 545, 10, 'Original Course Fee:');
  addText(360, 545, 10, formatMoney(snap.originalFee));
  addText(50, 528, 10, 'Discount / Concession:');
  addText(360, 528, 10, `- ${formatMoney(snap.discountAmount)}`);
  addText(50, 511, 10, 'Net Payable Fee:');
  addText(360, 511, 10, formatMoney(snap.finalPayable));
  addText(50, 494, 10, 'Total Paid Till Date:');
  addText(360, 494, 10, formatMoney(snap.totalPaidTillDate));
  addLine(50, 482, 545, 482);
  addText(50, 464, 11, 'Remaining Balance:', true);
  addText(360, 464, 11, formatMoney(snap.balanceAfterPayment), true);

  addLine(50, 435, 545, 435);
  addText(50, 412, 9, 'This is a system-generated verified fee receipt. No physical signature required.');

  const streamContent = commands.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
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
  ensureReceiptForTransaction,
  buildReceiptPdfBuffer,
};
