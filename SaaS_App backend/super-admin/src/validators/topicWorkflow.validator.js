const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const assignTopicStaffSchema = z.object({
  studentId: objectIdSchema,
  courseId: objectIdSchema,
  topicId: objectIdSchema,
  staffIds: z.array(objectIdSchema),
  replaceExisting: z.boolean().optional().default(true),
});

const updateTopicAssignmentStatusSchema = z.object({
  isActive: z.boolean(),
});

const updateTopicProgressSchema = z.object({
  studentId: objectIdSchema,
  courseId: objectIdSchema,
  topicId: objectIdSchema,
  status: z.enum(['not_started', 'in_progress', 'completed']),
  remarks: z.string().trim().optional().default(''),
});

const syncTopicProgressSchema = z.object({
  studentId: objectIdSchema.optional(),
  courseId: objectIdSchema,
});

module.exports = {
  assignTopicStaffSchema,
  updateTopicAssignmentStatusSchema,
  updateTopicProgressSchema,
  syncTopicProgressSchema,
};
