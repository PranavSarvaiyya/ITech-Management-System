const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const createToolSchema = z.object({
  name: z.string().trim().min(1, 'Tool name is required'),
  description: z.string().trim().optional().default(''),
  logoUrl: z.string().trim().optional().default(''),
  displayOrder: z.number().int().min(0).optional(),
});

const updateToolSchema = z.object({
  name: z.string().trim().min(1, 'Tool name cannot be empty').optional(),
  description: z.string().trim().optional(),
  logoUrl: z.string().trim().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const createNoteSchema = z.object({
  title: z.string().trim().min(1, 'Note title is required'),
  url: z
    .string()
    .trim()
    .url('Please provide a valid URL (e.g. https://...)')
    .refine((val) => /^https?:\/\//i.test(val), 'URL must start with http:// or https://'),
  description: z.string().trim().optional().default(''),
  displayOrder: z.number().int().min(0).optional(),
});

const updateNoteSchema = z.object({
  title: z.string().trim().min(1, 'Note title cannot be empty').optional(),
  url: z
    .string()
    .trim()
    .url('Please provide a valid URL (e.g. https://...)')
    .refine((val) => /^https?:\/\//i.test(val), 'URL must start with http:// or https://')
    .optional(),
  description: z.string().trim().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const reorderSchema = z.object({
  orderedIds: z.array(objectIdSchema).min(1, 'orderedIds must contain at least one ID'),
});

const createTopicSchema = z.object({
  courseId: objectIdSchema,
  name: z.string().trim().min(1, 'Topic name is required'),
  description: z.string().trim().optional().default(''),
  imageUrl: z.string().trim().optional().default(''),
  displayOrder: z.number().int().min(0).optional(),
});

const updateTopicSchema = z.object({
  name: z.string().trim().min(1, 'Topic name cannot be empty').optional(),
  description: z.string().trim().optional(),
  imageUrl: z.string().trim().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const createChapterSchema = z.object({
  topicId: objectIdSchema,
  name: z.string().trim().min(1, 'Chapter name is required'),
  description: z.string().trim().optional().default(''),
  displayOrder: z.number().int().min(0).optional(),
});

const updateChapterSchema = z.object({
  name: z.string().trim().min(1, 'Chapter name cannot be empty').optional(),
  description: z.string().trim().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

module.exports = {
  createToolSchema,
  updateToolSchema,
  createNoteSchema,
  updateNoteSchema,
  reorderSchema,
  createTopicSchema,
  updateTopicSchema,
  createChapterSchema,
  updateChapterSchema,
  toggleStatusSchema,
};
