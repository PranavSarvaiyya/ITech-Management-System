const { z } = require('zod');

const createCourseSchema = z.object({
  title: z.string().trim().min(2, 'Course title must be at least 2 characters'),
  description: z.string().trim().optional().default(''),
  duration: z.string().trim().optional().default(''),
});

const updateCourseSchema = z
  .object({
    title: z.string().trim().min(2, 'Course title must be at least 2 characters').optional(),
    description: z.string().trim().optional(),
    duration: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

const updateCourseStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});

module.exports = {
  createCourseSchema,
  updateCourseSchema,
  updateCourseStatusSchema,
};
