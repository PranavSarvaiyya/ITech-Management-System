const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const StaffProfile = require('../models/StaffProfile');
const { logActivity } = require('../utils/activityLogger');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/**
 * Format a StaffProfile document (with populated or passed User) into a safe API response object.
 */
function formatStaff(profile, userDoc) {
  const user = userDoc || profile.userId || {};
  return {
    id: profile._id,
    userId: user._id || profile.userId,
    organizationId: profile.organizationId,
    name: user.name || '',
    email: user.email || '',
    role: user.role || 'staff',
    phone: profile.phone,
    specialization: profile.specialization,
    isActive: profile.isActive,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

/**
 * POST /api/staff
 * Create a Staff/Trainer account (User + StaffProfile) in the Super Admin's organization.
 */
async function createStaff(req, res, next) {
  let createdUser = null;

  try {
    const { name, email, password, phone, specialization } = req.body;
    const normalizedEmail = email.toLowerCase();

    const existingUser = await User.findOne({ email: normalizedEmail }).lean();
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    createdUser = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role: 'staff',
      organizationId: req.user.organizationId,
      isActive: true,
    });

    const profile = await StaffProfile.create({
      organizationId: req.user.organizationId,
      userId: createdUser._id,
      phone,
      specialization,
      isActive: true,
      createdBy: req.user.userId,
    });

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Staff',
      entityId: profile._id,
      description: `Created staff member "${createdUser.name}" (${createdUser.email})`,
      afterData: { name: createdUser.name, email: createdUser.email, specialization },
    });

    return res.status(201).json({
      success: true,
      message: 'Staff member created successfully',
      data: {
        staff: formatStaff(profile, createdUser),
      },
    });
  } catch (error) {
    if (createdUser) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    }
    return next(error);
  }
}

/**
 * GET /api/staff
 * List staff members belonging to the authenticated Super Admin's organization.
 */
async function listStaff(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };

    if (req.query.isActive === 'true') {
      filter.isActive = true;
    } else if (req.query.isActive === 'false') {
      filter.isActive = false;
    }

    const profiles = await StaffProfile.find(filter)
      .populate('userId', 'name email role isActive')
      .sort({ createdAt: -1 })
      .lean();

    let staffList = profiles.map((profile) => formatStaff(profile));

    if (req.query.search && req.query.search.trim()) {
      const term = req.query.search.trim().toLowerCase();
      staffList = staffList.filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          s.email.toLowerCase().includes(term) ||
          s.specialization.toLowerCase().includes(term)
      );
    }

    return res.status(200).json({
      success: true,
      count: staffList.length,
      data: { staff: staffList },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/staff/:id
 * Fetch a single staff member scoped to the authenticated organization.
 */
async function getStaffById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid staff ID',
      });
    }

    const profile = await StaffProfile.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    })
      .populate('userId', 'name email role isActive')
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: { staff: formatStaff(profile) },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/staff/:id
 * Update staff profile fields (and user name if provided) within the authenticated organization.
 */
async function updateStaff(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid staff ID',
      });
    }

    const profile = await StaffProfile.findOne({
      _id: id,
      organizationId: req.user.organizationId,
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found',
      });
    }

    const { name, phone, specialization } = req.body;

    if (name !== undefined) {
      await User.updateOne(
        { _id: profile.userId, organizationId: req.user.organizationId },
        { $set: { name } }
      );
    }

    if (phone !== undefined) profile.phone = phone;
    if (specialization !== undefined) profile.specialization = specialization;
    await profile.save();

    const updated = await StaffProfile.findById(profile._id)
      .populate('userId', 'name email role isActive')
      .lean();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Staff',
      entityId: profile._id,
      description: `Updated staff member "${updated.userId?.name || ''}"`,
      afterData: { name: updated.userId?.name, phone: updated.phone, specialization: updated.specialization },
    });

    return res.status(200).json({
      success: true,
      message: 'Staff member updated successfully',
      data: { staff: formatStaff(updated) },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/staff/:id/status
 * Activate or deactivate a staff member (syncs both StaffProfile and User.isActive).
 */
async function updateStaffStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid staff ID',
      });
    }

    const { isActive } = req.body;

    const profile = await StaffProfile.findOneAndUpdate(
      { _id: id, organizationId: req.user.organizationId },
      { $set: { isActive } },
      { new: true }
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found',
      });
    }

    await User.updateOne(
      { _id: profile.userId, organizationId: req.user.organizationId },
      { $set: { isActive } }
    );

    const updated = await StaffProfile.findById(profile._id)
      .populate('userId', 'name email role isActive')
      .lean();

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'Staff',
      entityId: profile._id,
      description: `${isActive ? 'Activated' : 'Deactivated'} staff member "${updated.userId?.name || ''}"`,
      beforeData: { isActive: !isActive },
      afterData: { isActive },
    });

    return res.status(200).json({
      success: true,
      message: `Staff member ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: { staff: formatStaff(updated) },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createStaff,
  listStaff,
  getStaffById,
  updateStaff,
  updateStaffStatus,
};
