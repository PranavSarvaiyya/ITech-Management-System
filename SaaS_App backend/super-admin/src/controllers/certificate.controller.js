const Certificate = require('../models/Certificate');
const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');
const Organization = require('../models/Organization');
const {
  generateCertificateNumber,
  checkCertificateEligibility,
  buildCertificatePdfBuffer,
} = require('../utils/certificateHelper');
const { logActivity } = require('../utils/activityLogger');

async function resolveStudent(organizationId, studentId) {
  return StudentProfile.findOne({
    organizationId,
    $or: [{ _id: studentId }, { userId: studentId }],
  })
    .populate('userId', 'name email')
    .lean();
}

const listCertificates = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const filter = { organizationId };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.courseId) filter.courseId = req.query.courseId;

    const certificates = await Certificate.find(filter)
      .populate({
        path: 'studentId',
        select: 'phone userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .populate('courseId', 'title')
      .populate('approvedBy', 'name email')
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: certificates });
  } catch (error) {
    return next(error);
  }
};

const getCertificateEligibility = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const { studentId, courseId } = req.query;
    if (!studentId || !courseId) {
      return res.status(400).json({
        success: false,
        message: 'studentId and courseId query parameters are required',
      });
    }

    const [student, course] = await Promise.all([
      resolveStudent(organizationId, studentId),
      Course.findOne({ _id: courseId, organizationId }).select('_id title').lean(),
    ]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    const eligibility = await checkCertificateEligibility(organizationId, student._id, course._id);
    return res.status(200).json({
      success: true,
      data: {
        studentName: student.userId?.name || 'Student',
        courseTitle: course.title,
        ...eligibility,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const requestCertificate = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const { studentId, courseId } = req.body;
    if (!studentId || !courseId) {
      return res.status(400).json({ success: false, message: 'studentId and courseId are required' });
    }

    const [student, course, org] = await Promise.all([
      resolveStudent(organizationId, studentId),
      Course.findOne({ _id: courseId, organizationId }).select('_id title').lean(),
      Organization.findById(organizationId).select('name').lean(),
    ]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    const eligibility = await checkCertificateEligibility(organizationId, student._id, course._id);
    if (!eligibility.eligible) {
      const reasons = [];
      if (!eligibility.feePaid) reasons.push('Full course fee is not paid yet');
      if (!eligibility.courseCompleted) {
        reasons.push(
          `Course topics not fully completed (${eligibility.completedTopicsCount}/${eligibility.totalTopicsCount})`
        );
      }
      return res.status(400).json({
        success: false,
        message: reasons.join('. '),
        data: eligibility,
      });
    }

    let cert = await Certificate.findOne({
      organizationId,
      studentId: student._id,
      courseId: course._id,
    });

    if (cert && cert.status === 'approved') {
      return res.status(200).json({
        success: true,
        message: 'Certificate is already approved and issued',
        data: cert,
      });
    }

    if (cert) {
      cert.status = 'pending_approval';
      cert.feePaid = true;
      cert.courseCompleted = true;
      cert.completedTopicsCount = eligibility.completedTopicsCount;
      cert.totalTopicsCount = eligibility.totalTopicsCount;
      cert.assignedStaffIds = eligibility.assignedStaffIds;
      cert.requestedAt = new Date();
      cert.rejectedReason = '';
      await cert.save();
    } else {
      cert = await Certificate.create({
        organizationId,
        studentId: student._id,
        courseId: course._id,
        instituteName: org?.name || 'I-Tech Management System',
        studentName: student.userId?.name || 'Student',
        studentEmail: student.userId?.email || '',
        courseTitle: course.title,
        status: 'pending_approval',
        feePaid: true,
        courseCompleted: true,
        completedTopicsCount: eligibility.completedTopicsCount,
        totalTopicsCount: eligibility.totalTopicsCount,
        assignedStaffIds: eligibility.assignedStaffIds,
        requestedAt: new Date(),
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Certificate request created and assigned staff notified for approval',
      data: cert,
    });
  } catch (error) {
    return next(error);
  }
};

const decideCertificate = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const { decision, rejectedReason = '' } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: 'decision must be approved or rejected',
      });
    }

    const cert = await Certificate.findOne({ _id: req.params.id, organizationId });
    if (!cert) {
      return res.status(404).json({ success: false, message: 'Certificate request not found' });
    }

    if (decision === 'approved') {
      const eligibility = await checkCertificateEligibility(
        organizationId,
        cert.studentId,
        cert.courseId
      );
      if (!eligibility.eligible) {
        return res.status(400).json({
          success: false,
          message: 'Cannot approve: full fee must be paid and all course topics completed',
          data: eligibility,
        });
      }

      if (!cert.certificateNumber) {
        cert.certificateNumber = generateCertificateNumber(new Date());
      }
      cert.status = 'approved';
      cert.feePaid = true;
      cert.courseCompleted = true;
      cert.completedTopicsCount = eligibility.completedTopicsCount;
      cert.totalTopicsCount = eligibility.totalTopicsCount;
      cert.approvedBy = req.user.userId;
      cert.approvedByRole = 'super_admin';
      cert.approvedAt = new Date();
      cert.rejectedReason = '';
    } else {
      cert.status = 'rejected';
      cert.rejectedReason = String(rejectedReason || '').trim() || 'Rejected by Super Admin';
    }

    await cert.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Certificate',
      entityId: cert._id,
      description: `Certificate ${decision} for ${cert.studentName} (${cert.courseTitle})`,
      afterData: { status: cert.status, certificateNumber: cert.certificateNumber },
    });

    return res.status(200).json({
      success: true,
      message: `Certificate ${decision}`,
      data: cert,
    });
  } catch (error) {
    return next(error);
  }
};

const downloadCertificatePdf = async (req, res, next) => {
  try {
    const cert = await Certificate.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    }).lean();

    if (!cert) {
      return res.status(404).json({ success: false, message: 'Certificate not found' });
    }
    if (cert.status !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Certificate must be approved before downloading PDF',
      });
    }

    const pdfBuffer = buildCertificatePdfBuffer(cert);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="certificate-${cert.certificateNumber || cert._id}.pdf"`
    );
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listCertificates,
  getCertificateEligibility,
  requestCertificate,
  decideCertificate,
  downloadCertificatePdf,
};
