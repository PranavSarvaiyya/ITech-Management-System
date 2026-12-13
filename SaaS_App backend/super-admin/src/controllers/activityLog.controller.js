const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');

/**
 * GET /api/activity-logs
 * Searchable, filterable, paginated append-only activity logs (newest first).
 */
async function listActivityLogs(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const {
      startDate,
      endDate,
      actorId,
      module,
      actionType,
      search,
      page = '1',
      limit = '25',
    } = req.query;

    const filter = { organizationId };

    if (actorId) filter.actorId = actorId;
    if (module) filter.module = module;
    if (actionType) filter.actionType = actionType;

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { actorName: regex },
        { description: regex },
        { module: regex },
        { actionType: regex },
        { entityId: regex },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total, admins, modules, actionTypes] = await Promise.all([
      ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
      ActivityLog.countDocuments(filter),
      User.find({ organizationId, role: 'super_admin' }).select('_id name email').lean(),
      ActivityLog.distinct('module', { organizationId }),
      ActivityLog.distinct('actionType', { organizationId }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        logs,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
        filters: {
          admins,
          modules: modules.sort(),
          actionTypes: actionTypes.sort(),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listActivityLogs };
