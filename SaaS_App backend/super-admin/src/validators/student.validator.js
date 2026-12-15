const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const topicAssignmentItemSchema = z.object({
  courseId: objectIdSchema,
  topicId: objectIdSchema,
  staffIds: z.array(objectIdSchema),
});

const createStudentSchema = z.object({
  name: z.string().trim().min(2, 'Student name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().trim().optional().default(''),
  courseIds: z.array(objectIdSchema).optional().default([]),
  staffIds: z.array(objectIdSchema).optional().default([]),
  topicAssignments: z.array(topicAssignmentItemSchema).optional().default([]),
});

const updateStudentSchema = z
  .object({
    name: z.string().trim().min(2, 'Student name must be at least 2 characters').optional(),
    phone: z.string().trim().optional(),
    courseIds: z.array(objectIdSchema).optional(),
    staffIds: z.array(objectIdSchema).optional(),
    topicAssignments: z.array(topicAssignmentItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

const updateStudentStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});

module.exports = {
  createStudentSchema,
  updateStudentSchema,
  updateStudentStatusSchema,
};
