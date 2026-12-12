const { z } = require('zod');

const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Staff name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().trim().optional().default(''),
  specialization: z.string().trim().optional().default(''),
});

const updateStaffSchema = z
  .object({
    name: z.string().trim().min(2, 'Staff name must be at least 2 characters').optional(),
    phone: z.string().trim().optional(),
    specialization: z.string().trim().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

const updateStaffStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});

module.exports = {
  createStaffSchema,
  updateStaffSchema,
  updateStaffStatusSchema,
};
