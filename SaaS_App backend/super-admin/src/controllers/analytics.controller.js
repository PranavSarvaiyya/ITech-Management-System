const mongoose = require('mongoose');
const Course = require('../models/Course');
const StaffProfile = require('../models/StaffProfile');
const StudentProfile = require('../models/StudentProfile');
const StaffStudentAssignment = require('../models/StaffStudentAssignment');
const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');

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

module.exports = {
  getOverview,
  getDailyAttendance,
};
