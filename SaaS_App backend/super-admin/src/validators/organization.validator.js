const { z } = require('zod');

const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  allowedRadiusMeters: z.number().min(10).max(50000).optional().default(100),
  enforceGeofence: z.boolean().optional().default(true),
});

module.exports = {
  updateLocationSchema,
};
