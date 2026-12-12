const { z } = require('zod');

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerOrganizationSchema = z.object({
  organizationName: z.string().trim().min(2, 'Organization name must be at least 2 characters'),
  organizationSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .optional(),
  name: z.string().trim().min(2, 'Admin name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerAdminSchema = z.object({
  name: z.string().trim().min(2, 'Admin name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

module.exports = {
  loginSchema,
  registerOrganizationSchema,
  registerAdminSchema,
};
