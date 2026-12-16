const { z } = require('zod');

const createCourseSchema = z.object({
  title: z.string().trim().min(2, 'Course title must be at least 2 characters'),
  category: z.string().trim().optional().default('General'),
  description: z.string().trim().optional().default(''),
  duration: z.string().trim().optional().default(''),
  price: z.coerce.number().min(0, 'Price must be 0 or greater').optional().default(0),
  currency: z.string().trim().toUpperCase().optional().default('INR'),
  isPublished: z.boolean().optional().default(true),
});

const updateCourseSchema = z
  .object({
    title: z.string().trim().min(2, 'Course title must be at least 2 characters').optional(),
    category: z.string().trim().optional(),
    description: z.string().trim().optional(),
    duration: z.string().trim().optional(),
    price: z.coerce.number().min(0, 'Price must be 0 or greater').optional(),
    currency: z.string().trim().toUpperCase().optional(),
    isPublished: z.boolean().optional(),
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
