const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const createAssignmentSchema = z.object({
  staffId: objectIdSchema,
  studentId: objectIdSchema,
  courseId: objectIdSchema.nullable().optional().default(null),
});

const bulkCreateAssignmentSchema = z.object({
  staffId: objectIdSchema,
  studentIds: z.array(objectIdSchema).min(1, 'At least one studentId is required'),
  courseId: objectIdSchema.nullable().optional().default(null),
});

const updateAssignmentStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});

module.exports = {
  createAssignmentSchema,
  bulkCreateAssignmentSchema,
  updateAssignmentStatusSchema,
};
