const Organization = require('../models/Organization');
const { logActivity } = require('../utils/activityLogger');

/**
 * GET /api/organization/location
 * Retrieve geofence location settings for the Super Admin's organization.
 */
async function getLocationSettings(req, res, next) {
  try {
    const org = await Organization.findById(req.user.organizationId)
      .select('name slug location')
      .lean();

    if (!org) {
      return res.status(404).json({
        success: false,
        message: 'Organization not found',
      });
    }

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Organization',
      entityId: org._id,
      description: 'Updated institute geofence location settings',
      afterData: org.location,
    });

    return res.status(200).json({
      success: true,
      data: {
        organizationId: org._id,
        name: org.name,
        location: org.location || {
          latitude: null,
          longitude: null,
          allowedRadiusMeters: 100,
          enforceGeofence: false,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/organization/location
 * Configure campus latitude, longitude, allowed radius (meters), and geofence enforcement.
 */
async function updateLocationSettings(req, res, next) {
  try {
    const { latitude, longitude, allowedRadiusMeters, enforceGeofence } = req.body;

    const org = await Organization.findByIdAndUpdate(
      req.user.organizationId,
      {
        $set: {
          location: {
            latitude,
            longitude,
            allowedRadiusMeters,
            enforceGeofence,
          },
        },
      },
      { new: true }
    )
      .select('name slug location')
      .lean();

    if (!org) {
      return res.status(404).json({
        success: false,
        message: 'Organization not found',
      });
    }

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Organization',
      entityId: org._id,
      description: 'Updated institute geofence location settings',
      afterData: org.location,
    });

    return res.status(200).json({
      success: true,
      message: 'Institute geofence location updated successfully',
      data: {
        organizationId: org._id,
        name: org.name,
        location: org.location,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getLocationSettings,
  updateLocationSettings,
};
