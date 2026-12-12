const { z } = require('zod');

const decideLeaveSchema = z.object({
  status: z.enum(['approved', 'rejected', 'on_hold'], {
    error: 'Status must be approved, rejected, or on_hold',
  }),
  reviewNote: z.string().trim().optional().default(''),
});

module.exports = {
  decideLeaveSchema,
};
