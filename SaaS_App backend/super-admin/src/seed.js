require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Organization = require('./models/Organization');
const User = require('./models/User');

/**
 * Idempotent seed script: creates a default Organization and initial Super Admin if missing.
 */
async function seed() {
  await connectDB();

  const orgName = process.env.SEED_ORG_NAME || 'Demo Institute';
  const orgSlug = process.env.SEED_ORG_SLUG || 'demo-institute';
  const adminName = process.env.SEED_ADMIN_NAME || 'Super Admin';
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@institute.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';

  let org = await Organization.findOne({ slug: orgSlug });
  if (!org) {
    org = await Organization.create({
      name: orgName,
      slug: orgSlug,
      isActive: true,
    });
    console.log(`Created organization: ${org.name} (${org._id})`);
  } else {
    console.log(`Organization already exists: ${org.name} (${org._id})`);
  }

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    admin = await User.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: 'super_admin',
      organizationId: org._id,
      isActive: true,
    });
    console.log(`Created Super Admin: ${admin.email} (password: ${adminPassword})`);
  } else {
    console.log(`Super Admin already exists: ${admin.email}`);
  }

  await mongoose.disconnect();
  console.log('Seed completed.');
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
