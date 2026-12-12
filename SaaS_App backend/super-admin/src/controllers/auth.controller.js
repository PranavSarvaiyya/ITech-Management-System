const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Organization = require('../models/Organization');

/**
 * Convert an organization name into a URL-safe slug.
 */
function toSlug(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generate a signed JWT containing user identity, role, and organization context.
 */
function signToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId.toString(),
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * POST /api/auth/login
 * Authenticate a user by email and password and return a JWT token.
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const org = await Organization.findById(user.organizationId).lean();
    if (!org || !org.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Organization is inactive or unavailable',
      });
    }

    const token = signToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId,
          organizationName: org.name,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/register-organization
 * Public SaaS signup: creates a new Organization and its initial Super Admin.
 */
async function registerOrganization(req, res, next) {
  let createdOrg = null;

  try {
    const { organizationName, organizationSlug, name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase();
    const slug = organizationSlug || toSlug(organizationName);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: 'Could not generate a valid organization slug',
      });
    }

    const [existingUser, existingOrg] = await Promise.all([
      User.findOne({ email: normalizedEmail }).lean(),
      Organization.findOne({ slug }).lean(),
    ]);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    if (existingOrg) {
      return res.status(409).json({
        success: false,
        message: 'An organization with this slug already exists',
      });
    }

    createdOrg = await Organization.create({
      name: organizationName,
      slug,
      isActive: true,
    });

    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role: 'super_admin',
      organizationId: createdOrg._id,
      isActive: true,
    });

    const token = signToken(admin);

    return res.status(201).json({
      success: true,
      message: 'Organization and Super Admin registered successfully',
      data: {
        token,
        user: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          organizationId: createdOrg._id,
          organizationName: createdOrg.name,
        },
      },
    });
  } catch (error) {
    if (createdOrg) {
      await Organization.deleteOne({ _id: createdOrg._id }).catch(() => {});
    }
    return next(error);
  }
}

/**
 * POST /api/auth/register-admin
 * Protected: allows an existing Super Admin to add another Super Admin in the same organization.
 */
async function registerAdmin(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase();

    const existingUser = await User.findOne({ email: normalizedEmail }).lean();
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newAdmin = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role: 'super_admin',
      organizationId: req.user.organizationId,
      isActive: true,
    });

    return res.status(201).json({
      success: true,
      message: 'Super Admin created successfully',
      data: {
        user: {
          id: newAdmin._id,
          name: newAdmin.name,
          email: newAdmin.email,
          role: newAdmin.role,
          organizationId: newAdmin.organizationId,
          isActive: newAdmin.isActive,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Return the currently authenticated user's profile and organization context.
 */
async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

module.exports = {
  login,
  registerOrganization,
  registerAdmin,
  getMe,
};
