const mongoose = require('mongoose');
const Course = require('../models/Course');
const StaffProfile = require('../models/StaffProfile');
const StudentProfile = require('../models/StudentProfile');
const StaffStudentAssignment = require('../models/StaffStudentAssignment');
const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');
const Topic = require('../models/Topic');
const TopicStaffAssignment = require('../models/TopicStaffAssignment');
const StudentTopicProgress = require('../models/StudentTopicProgress');

/**
 * Return today's date string in YYYY-MM-DD (UTC).
 */
function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Compute break minutes and net working minutes for an attendance record.
 */
function computeAttendanceDurations(record) {
  const now = new Date();
  const breaks = (record.breaks || []).map((b) => {
    const start = new Date(b.startAt);
    const end = b.endAt ? new Date(b.endAt) : now;
    const durationMinutes = Math.max(0, Math.round((end - start) / 60000));
    return {
      startAt: b.startAt,
      endAt: b.endAt,
      durationMinutes,
    };
  });

  const totalBreakMinutes = breaks.reduce((sum, b) => sum + b.durationMinutes, 0);
  const checkIn = new Date(record.checkInAt);
  const effectiveEnd = record.checkOutAt ? new Date(record.checkOutAt) : now;
  const grossMinutes = Math.max(0, Math.round((effectiveEnd - checkIn) / 60000));
  const netWorkMinutes = Math.max(0, grossMinutes - totalBreakMinutes);

  return {
    breaks,
    totalBreakMinutes,
    netWorkMinutes,
  };
}

/**
 * GET /api/analytics/overview
 * High-level counts and today's staff attendance summary for the Super Admin dashboard.
 */
async function getOverview(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const today = req.query.date || getTodayDateString();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Expected YYYY-MM-DD',
      });
    }

    const [
      activeCourses,
      activeStaff,
      activeStudents,
      activeAssignments,
      pendingLeaves,
      todayAttendance,
    ] = await Promise.all([
      Course.countDocuments({ organizationId, isActive: true }),
      StaffProfile.countDocuments({ organizationId, isActive: true }),
      StudentProfile.countDocuments({ organizationId, isActive: true }),
      StaffStudentAssignment.countDocuments({ organizationId, isActive: true }),
      LeaveRequest.countDocuments({ organizationId, status: 'pending' }),
      Attendance.find({ organizationId, date: today }).select('status').lean(),
    ]);

    const attendanceSummary = {
      date: today,
      totalRecords: todayAttendance.length,
      checkedIn: todayAttendance.filter((a) => a.status === 'checked_in').length,
      onBreak: todayAttendance.filter((a) => a.status === 'on_break').length,
      checkedOut: todayAttendance.filter((a) => a.status === 'checked_out').length,
    };

    return res.status(200).json({
      success: true,
      data: {
        counts: {
          activeCourses,
          activeStaff,
          activeStudents,
          activeAssignments,
          pendingLeaves,
        },
        attendanceSummary,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/analytics/attendance
 * Per-day staff attendance report with check-in, check-out, breaks, and net work minutes.
 * Query params: ?date=YYYY-MM-DD (or ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD), ?staffProfileId=...
 */
async function getDailyAttendance(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const filter = { organizationId };

    if (req.query.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Expected YYYY-MM-DD',
        });
      }
      filter.date = req.query.date;
    } else if (req.query.startDate || req.query.endDate) {
      filter.date = {};
      if (req.query.startDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid startDate format. Expected YYYY-MM-DD',
          });
        }
        filter.date.$gte = req.query.startDate;
      }
      if (req.query.endDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid endDate format. Expected YYYY-MM-DD',
          });
        }
        filter.date.$lte = req.query.endDate;
      }
    } else {
      filter.date = getTodayDateString();
    }

    if (req.query.staffProfileId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.staffProfileId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid staffProfileId filter',
        });
      }
      filter.staffProfileId = req.query.staffProfileId;
    }

    const records = await Attendance.find(filter)
      .populate('userId', 'name email')
      .populate('staffProfileId', 'phone specialization')
      .sort({ date: -1, checkInAt: 1 })
      .lean();

    const attendance = records.map((record) => {
      const durations = computeAttendanceDurations(record);
      return {
        id: record._id,
        date: record.date,
        status: record.status,
        staff: {
          staffProfileId: record.staffProfileId?._id || record.staffProfileId,
          userId: record.userId?._id || record.userId,
          name: record.userId?.name || '',
          email: record.userId?.email || '',
          phone: record.staffProfileId?.phone || '',
          specialization: record.staffProfileId?.specialization || '',
        },
        checkInAt: record.checkInAt,
        checkInLocation: record.checkInLocation || null,
        checkOutAt: record.checkOutAt,
        checkOutLocation: record.checkOutLocation || null,
        breaks: durations.breaks,
        totalBreakMinutes: durations.totalBreakMinutes,
        netWorkMinutes: durations.netWorkMinutes,
      };
    });

    return res.status(200).json({
      success: true,
      count: attendance.length,
      data: { attendance },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/analytics/student-report?studentId=...
 * Generate student analysis report data (summary + topic-wise progress breakdown).
 */
async function getStudentReport(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const { studentId } = req.query;

    const studentFilter = { organizationId };
    if (studentId) {
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return res.status(400).json({ success: false, message: 'Invalid studentId' });
      }
      studentFilter._id = studentId;
    }

    const students = await StudentProfile.find(studentFilter)
      .populate('userId', 'name email')
      .populate('courseIds', 'title')
      .sort({ createdAt: -1 })
      .lean();

    if (studentId && students.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const studentIds = students.map((s) => s._id);
    const allCourseIds = [
      ...new Set(students.flatMap((s) => (s.courseIds || []).map((c) => String(c._id)))),
    ];

    const [topics, progressDocs, topicAssignments, generalAssignments, leaves] = await Promise.all([
      Topic.find({ organizationId, courseId: { $in: allCourseIds }, isActive: true })
        .sort({ displayOrder: 1 })
        .lean(),
      StudentTopicProgress.find({ organizationId, studentId: { $in: studentIds } })
        .populate('updatedBy', 'name')
        .lean(),
      TopicStaffAssignment.find({ organizationId, studentId: { $in: studentIds }, isActive: true })
        .populate({ path: 'staffId', populate: { path: 'userId', select: 'name' } })
        .lean(),
      StaffStudentAssignment.find({ organizationId, studentId: { $in: studentIds }, isActive: true })
        .populate({ path: 'staffId', populate: { path: 'userId', select: 'name' } })
        .lean(),
      LeaveRequest.find({
        organizationId,
        userId: { $in: students.map((s) => s.userId?._id).filter(Boolean) },
      }).lean(),
    ]);

    const topicsByCourse = new Map();
    for (const t of topics) {
      const cKey = String(t.courseId);
      if (!topicsByCourse.has(cKey)) topicsByCourse.set(cKey, []);
      topicsByCourse.get(cKey).push(t);
    }

    const progressMap = new Map();
    for (const p of progressDocs) {
      progressMap.set(`${p.studentId}:${p.courseId}:${p.topicId}`, p);
    }

    const topicStaffMap = new Map();
    for (const a of topicAssignments) {
      const key = `${a.studentId}:${a.courseId}:${a.topicId}`;
      if (!topicStaffMap.has(key)) topicStaffMap.set(key, []);
      const name = a.staffId?.userId?.name;
      if (name && !topicStaffMap.get(key).includes(name)) {
        topicStaffMap.get(key).push(name);
      }
    }

    const generalStaffMap = new Map();
    for (const a of generalAssignments) {
      const key = String(a.studentId);
      if (!generalStaffMap.has(key)) generalStaffMap.set(key, []);
      const name = a.staffId?.userId?.name;
      if (name && !generalStaffMap.get(key).includes(name)) {
        generalStaffMap.get(key).push(name);
      }
    }

    const leavesByUser = new Map();
    for (const l of leaves) {
      const key = String(l.userId);
      if (!leavesByUser.has(key)) leavesByUser.set(key, { total: 0, approved: 0, pending: 0 });
      const stats = leavesByUser.get(key);
      stats.total += 1;
      if (l.status === 'approved') stats.approved += 1;
      if (l.status === 'pending') stats.pending += 1;
    }

    const report = students.map((st) => {
      const enrolled = st.courseIds || [];
      const topicDetails = [];
      let completedTopics = 0;
      let inProgressTopics = 0;

      for (const course of enrolled) {
        const courseTopics = topicsByCourse.get(String(course._id)) || [];
        for (const topic of courseTopics) {
          const prog = progressMap.get(`${st._id}:${course._id}:${topic._id}`);
          const status = prog?.status || 'not_started';
          if (status === 'completed') completedTopics += 1;
          else if (status === 'in_progress') inProgressTopics += 1;

          topicDetails.push({
            courseTitle: course.title,
            topicName: topic.name,
            assignedTrainers:
              (topicStaffMap.get(`${st._id}:${course._id}:${topic._id}`) || []).join(', ') || '-',
            status,
            completedAt: prog?.completedAt || null,
            updatedBy: prog?.updatedBy?.name || '-',
            remarks: prog?.remarks || '',
          });
        }
      }

      const totalTopics = topicDetails.length;
      const completionPercent =
        totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
      const leaveStats = leavesByUser.get(String(st.userId?._id)) || {
        total: 0,
        approved: 0,
        pending: 0,
      };

      return {
        studentId: st._id,
        name: st.userId?.name || '',
        email: st.userId?.email || '',
        phone: st.phone || '',
        status: st.isActive ? 'Active' : 'Inactive',
        createdAt: st.createdAt,
        enrolledCourses: enrolled.map((c) => c.title).join(', ') || '-',
        assignedStaff: (generalStaffMap.get(String(st._id)) || []).join(', ') || '-',
        totalTopics,
        completedTopics,
        inProgressTopics,
        notStartedTopics: Math.max(0, totalTopics - completedTopics - inProgressTopics),
        completionPercent,
        leaveTotal: leaveStats.total,
        leaveApproved: leaveStats.approved,
        topicDetails,
      };
    });

    return res.status(200).json({
      success: true,
      count: report.length,
      data: { report },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/analytics/staff-report?staffId=...
 * Generate staff progress & performance analysis report (topic assignments + student topic progress + attendance/leaves).
 */
async function getStaffReport(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const { staffId } = req.query;

    const staffFilter = { organizationId };
    if (staffId) {
      if (!mongoose.Types.ObjectId.isValid(staffId)) {
        return res.status(400).json({ success: false, message: 'Invalid staffId' });
      }
      staffFilter._id = staffId;
    }

    const staffList = await StaffProfile.find(staffFilter)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    if (staffId && staffList.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    const staffIds = staffList.map((s) => s._id);
    const staffUserIds = staffList.map((s) => s.userId?._id).filter(Boolean);

    const [topicAssignments, generalAssignments, attendanceDocs, leaves] = await Promise.all([
      TopicStaffAssignment.find({ organizationId, staffId: { $in: staffIds }, isActive: true })
        .populate({ path: 'studentId', populate: { path: 'userId', select: 'name email' } })
        .populate('courseId', 'title')
        .populate('topicId', 'name')
        .lean(),
      StaffStudentAssignment.find({ organizationId, staffId: { $in: staffIds }, isActive: true })
        .select('staffId studentId')
        .lean(),
      Attendance.find({ organizationId, staffProfileId: { $in: staffIds } }).lean(),
      LeaveRequest.find({ organizationId, userId: { $in: staffUserIds } }).lean(),
    ]);

    const studentIds = [...new Set(topicAssignments.map((a) => String(a.studentId?._id)).filter(Boolean))];
    const progressDocs =
      studentIds.length > 0
        ? await StudentTopicProgress.find({ organizationId, studentId: { $in: studentIds } }).lean()
        : [];

    const progressMap = new Map();
    for (const p of progressDocs) {
      progressMap.set(`${p.studentId}:${p.courseId}:${p.topicId}`, p);
    }

    const report = staffList.map((st) => {
      const sTopicAssigns = topicAssignments.filter((a) => String(a.staffId) === String(st._id));
      const sGeneralAssigns = generalAssignments.filter((a) => String(a.staffId) === String(st._id));
      const uniqueStudents = new Set([
        ...sGeneralAssigns.map((a) => String(a.studentId)),
        ...sTopicAssigns.map((a) => String(a.studentId?._id)).filter(Boolean),
      ]);

      let completedTopics = 0;
      let inProgressTopics = 0;

      const topicDetails = sTopicAssigns.map((a) => {
        const prog = progressMap.get(`${a.studentId?._id}:${a.courseId?._id}:${a.topicId?._id}`);
        const status = prog?.status || 'not_started';
        if (status === 'completed') completedTopics += 1;
        else if (status === 'in_progress') inProgressTopics += 1;

        return {
          studentName: a.studentId?.userId?.name || '-',
          courseTitle: a.courseId?.title || '-',
          topicName: a.topicId?.name || '-',
          status,
          completedAt: prog?.completedAt || null,
          remarks: prog?.remarks || '',
        };
      });

      const totalAssignedTopics = topicDetails.length;
      const completionPercent =
        totalAssignedTopics > 0 ? Math.round((completedTopics / totalAssignedTopics) * 100) : 0;

      const sAttendance = attendanceDocs.filter((a) => String(a.staffProfileId) === String(st._id));
      const totalNetWorkMinutes = sAttendance.reduce(
        (sum, rec) => sum + computeAttendanceDurations(rec).netWorkMinutes,
        0
      );

      const sLeaves = leaves.filter((l) => String(l.userId) === String(st.userId?._id));
      const approvedLeaves = sLeaves.filter((l) => l.status === 'approved').length;

      return {
        staffId: st._id,
        name: st.userId?.name || '',
        email: st.userId?.email || '',
        phone: st.phone || '',
        specialization: st.specialization || '',
        status: st.isActive ? 'Active' : 'Inactive',
        assignedStudentsCount: uniqueStudents.size,
        totalAssignedTopics,
        completedTopics,
        inProgressTopics,
        completionPercent,
        attendanceDays: sAttendance.length,
        totalNetWorkMinutes,
        leaveTotal: sLeaves.length,
        leaveApproved: approvedLeaves,
        topicDetails,
      };
    });

    return res.status(200).json({
      success: true,
      count: report.length,
      data: { report },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getOverview,
  getDailyAttendance,
  getStudentReport,
  getStaffReport,
};
