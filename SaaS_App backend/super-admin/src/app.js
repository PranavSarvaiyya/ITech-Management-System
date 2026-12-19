const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/course.routes');
const staffRoutes = require('./routes/staff.routes');
const studentRoutes = require('./routes/student.routes');
const assignmentRoutes = require('./routes/assignment.routes');
const leaveRoutes = require('./routes/leave.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const organizationRoutes = require('./routes/organization.routes');
const syllabusRoutes = require('./routes/syllabus.routes');
const topicAssignmentRoutes = require('./routes/topicAssignment.routes');
const topicProgressRoutes = require('./routes/topicProgress.routes');
const activityLogRoutes = require('./routes/activityLog.routes');
const resourceRoutes = require('./routes/resource.routes');
const chapterNoteRoutes = require('./routes/chapterNote.routes');
const paymentRoutes = require('./routes/payment.routes');
const referralRoutes = require('./routes/referral.routes');
const websiteControlsRoutes = require('./routes/websiteControls.routes');
const publicRoutes = require('./routes/public.routes');
const feeRoutes = require('./routes/fee.routes');
const certificateRoutes = require('./routes/certificate.routes');
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');

const app = express();

// Security & request parsing middleware
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Health check route
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'super-admin-backend',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/organization', organizationRoutes);
app.use('/api/syllabus', syllabusRoutes);
app.use('/api/topic-assignments', topicAssignmentRoutes);
app.use('/api/topic-progress', topicProgressRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/chapter-notes', chapterNoteRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/website', websiteControlsRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/certificates', certificateRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
