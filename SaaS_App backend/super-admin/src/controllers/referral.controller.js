const crypto = require('crypto');
const User = require('../models/User');
const ReferralCode = require('../models/ReferralCode');
const ReferralRelationship = require('../models/ReferralRelationship');
const { logActivity } = require('../utils/activityLogger');

async function generateUniqueCode(name = 'ITECH') {
  const prefix =
    name
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4) || 'REF';

  for (let i = 0; i < 10; i += 1) {
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidate = `${prefix}${suffix}`;
    const exists = await ReferralCode.exists({ code: candidate });
    if (!exists) return candidate;
  }
  return `REF${Date.now().toString(36).toUpperCase()}`;
}

/**
 * GET /api/referrals
 * List referral relationships, summary counts, and referral codes for the organization.
 */
async function listReferrals(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const { status, search, page = '1', limit = '25' } = req.query;

    const filter = { organizationId };
    if (status) filter.status = status;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.code = regex;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [referrals, total, allStatuses, codes, users] = await Promise.all([
      ReferralRelationship.find(filter)
        .populate('referrerUserId', 'name email role')
        .populate('referredUserId', 'name email')
        .populate('enrollmentCourseId', 'title')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      ReferralRelationship.countDocuments(filter),
      ReferralRelationship.find({ organizationId }).select('status').lean(),
      ReferralCode.find({ organizationId })
        .populate('userId', 'name email role')
        .sort({ createdAt: -1 })
        .lean(),
      User.find({ organizationId, isActive: true }).select('_id name email role').lean(),
    ]);

    const summary = {
      totalReferrals: allStatuses.length,
      registeredCount: allStatuses.filter((r) => r.status === 'registered').length,
      enrolledCount: allStatuses.filter((r) => r.status === 'enrolled').length,
      cancelledCount: allStatuses.filter((r) => r.status === 'cancelled').length,
      activeCodesCount: codes.filter((c) => c.isActive).length,
    };

    const countByCode = new Map();
    for (const rel of await ReferralRelationship.find({ organizationId }).select('code').lean()) {
      countByCode.set(rel.code, (countByCode.get(rel.code) || 0) + 1);
    }

    const enrichedCodes = codes.map((c) => ({
      ...c,
      totalReferrals: countByCode.get(c.code) || 0,
    }));

    return res.status(200).json({
      success: true,
      data: {
        referrals,
        codes: enrichedCodes,
        users,
        summary,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/referrals/generate
 * Generate (or return existing) unique referral code for an eligible user.
 */
async function generateReferralCode(req, res, next) {
  try {
    const organizationId = req.user.organizationId;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }

    const user = await User.findOne({ _id: userId, organizationId, isActive: true }).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'Active user not found' });
    }

    let existing = await ReferralCode.findOne({ organizationId, userId }).lean();
    if (existing) {
      return res.status(200).json({
        success: true,
        message: 'Referral code already exists for this user',
        data: { referralCode: existing },
      });
    }

    const code = await generateUniqueCode(user.name);
    const created = await ReferralCode.create({
      organizationId,
      userId,
      userRole: user.role,
      code,
      isActive: true,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'ReferralCode',
      entityId: created._id,
      description: `Generated referral code "${code}" for ${user.name}`,
      afterData: { userId, code },
    });

    return res.status(201).json({
      success: true,
      message: 'Referral code generated',
      data: { referralCode: created },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/referrals/:id/status
 * Update referral lifecycle status (registered | enrolled | cancelled) with audit history.
 */
async function updateReferralStatus(req, res, next) {
  try {
    const { status, note = '' } = req.body;
    if (!['registered', 'enrolled', 'cancelled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be registered, enrolled, or cancelled',
      });
    }

    const rel = await ReferralRelationship.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });

    if (!rel) {
      return res.status(404).json({ success: false, message: 'Referral record not found' });
    }

    const beforeStatus = rel.status;
    const now = new Date();
    rel.status = status;
    if (status === 'enrolled' && !rel.enrolledAt) rel.enrolledAt = now;
    if (status === 'cancelled' && !rel.cancelledAt) rel.cancelledAt = now;

    rel.statusHistory.push({
      status,
      note: note.trim(),
      changedAt: now,
    });

    await rel.save();

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'ReferralRelationship',
      entityId: rel._id,
      description: `Updated referral (${rel.code}) status from ${beforeStatus} to ${status}`,
      beforeData: { status: beforeStatus },
      afterData: { status },
    });

    return res.status(200).json({
      success: true,
      message: 'Referral status updated',
      data: { referral: rel },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listReferrals,
  generateReferralCode,
  updateReferralStatus,
};
