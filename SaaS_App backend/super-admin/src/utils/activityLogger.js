const ActivityLog = require('../models/ActivityLog');

/**
 * Record an append-only audit entry in ActivityLog without blocking the main request on log failure.
 */
async function logActivity({
  req,
  actor = null,
  actionType,
  module,
  entityId = '',
  description,
  beforeData = null,
  afterData = null,
}) {
  try {
    const resolvedActor = actor || req?.user;
    const actorId = resolvedActor?.userId || resolvedActor?._id;
    if (!resolvedActor || !resolvedActor.organizationId || !actorId) {
      return null;
    }

    const forwardedFor = req?.headers?.['x-forwarded-for'];
    const ipAddress =
      (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
      req?.ip ||
      '';
    const userAgent = req?.headers?.['user-agent'] || '';

    return await ActivityLog.create({
      organizationId: resolvedActor.organizationId,
      actorId,
      actorName: resolvedActor.name || 'Super Admin',
      actorRole: resolvedActor.role || 'super_admin',
      actionType,
      module,
      entityId: entityId ? String(entityId) : '',
      description,
      beforeData,
      afterData,
      ipAddress,
      userAgent,
    });
  } catch (err) {
    console.error('ActivityLog error:', err.message);
    return null;
  }
}

module.exports = { logActivity };
