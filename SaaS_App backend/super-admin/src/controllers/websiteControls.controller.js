const WebsiteBanner = require('../models/WebsiteBanner');
const Internship = require('../models/Internship');
const InternshipApplication = require('../models/InternshipApplication');
const SitePage = require('../models/SitePage');
const {
  uploadBufferToGridFS,
  openGridFSDownloadStream,
  deleteGridFSFile,
} = require('../utils/gridfs');
const { logActivity } = require('../utils/activityLogger');

// ---------------- BANNERS & OFFERS ----------------

async function listBanners(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.placement) filter.placement = req.query.placement;

    const banners = await WebsiteBanner.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { banners } });
  } catch (error) {
    return next(error);
  }
}

async function createBanner(req, res, next) {
  try {
    const {
      placement = 'hero',
      title,
      description = '',
      imageUrl = '',
      targetUrl = '',
      isActive = true,
      startDate = null,
      endDate = null,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Banner title is required' });
    }

    const count = await WebsiteBanner.countDocuments({
      organizationId: req.user.organizationId,
      placement,
    });

    const banner = await WebsiteBanner.create({
      organizationId: req.user.organizationId,
      placement,
      title: title.trim(),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
      targetUrl: targetUrl.trim(),
      displayOrder: count,
      isActive: isActive === true || isActive === 'true',
      startDate: startDate || null,
      endDate: endDate || null,
      createdBy: req.user.userId,
    });

    if (req.file) {
      const fileId = await uploadBufferToGridFS(
        req.file.buffer,
        req.file.originalname,
        { organizationId: String(req.user.organizationId), bannerId: String(banner._id) },
        req.file.mimetype
      );
      banner.imageGridFsId = fileId;
      banner.imageMimeType = req.file.mimetype;
      banner.imageUrl = `/api/public/banners/${banner._id}/image`;
      await banner.save();
    }

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'WebsiteBanner',
      entityId: banner._id,
      description: `Created ${placement} banner "${banner.title}"`,
      afterData: { placement, title: banner.title, isActive: banner.isActive },
    });

    return res.status(201).json({ success: true, message: 'Banner created', data: { banner } });
  } catch (error) {
    return next(error);
  }
}

async function updateBanner(req, res, next) {
  try {
    const banner = await WebsiteBanner.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    for (const key of ['placement', 'title', 'description', 'imageUrl', 'targetUrl']) {
      if (req.body[key] !== undefined) banner[key] = req.body[key];
    }
    if (req.body.isActive !== undefined) {
      banner.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }
    if (req.body.startDate !== undefined) banner.startDate = req.body.startDate || null;
    if (req.body.endDate !== undefined) banner.endDate = req.body.endDate || null;

    if (req.file) {
      const oldId = banner.imageGridFsId;
      const newId = await uploadBufferToGridFS(
        req.file.buffer,
        req.file.originalname,
        { organizationId: String(req.user.organizationId), bannerId: String(banner._id) },
        req.file.mimetype
      );
      banner.imageGridFsId = newId;
      banner.imageMimeType = req.file.mimetype;
      banner.imageUrl = `/api/public/banners/${banner._id}/image`;
      await deleteGridFSFile(oldId);
    }

    await banner.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'WebsiteBanner',
      entityId: banner._id,
      description: `Updated banner "${banner.title}"`,
    });

    return res.status(200).json({ success: true, message: 'Banner updated', data: { banner } });
  } catch (error) {
    return next(error);
  }
}

async function reorderBanners(req, res, next) {
  try {
    const { orderedIds = [] } = req.body;
    await Promise.all(
      orderedIds.map((id, idx) =>
        WebsiteBanner.updateOne(
          { _id: id, organizationId: req.user.organizationId },
          { $set: { displayOrder: idx } }
        )
      )
    );
    return res.status(200).json({ success: true, message: 'Banners reordered' });
  } catch (error) {
    return next(error);
  }
}

async function deleteBanner(req, res, next) {
  try {
    const banner = await WebsiteBanner.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'WebsiteBanner',
      entityId: banner._id,
      description: `Deleted banner "${banner.title}"`,
    });

    return res.status(200).json({ success: true, message: 'Banner deleted' });
  } catch (error) {
    return next(error);
  }
}

// ---------------- INTERNSHIPS & APPLICATIONS ----------------

async function listInternships(req, res, next) {
  try {
    const internships = await Internship.find({ organizationId: req.user.organizationId })
      .populate({ path: 'notifyStaffIds', populate: { path: 'userId', select: 'name email' } })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { internships } });
  } catch (error) {
    return next(error);
  }
}

function parseStaffIdsInput(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return val ? val.split(',').map((s) => s.trim()).filter(Boolean) : [];
    }
  }
  return [];
}

async function createInternship(req, res, next) {
  try {
    const {
      title,
      description = '',
      bannerUrl = '',
      buttonLabel = 'Apply Now',
      deadline = null,
      notifyStaffIds = [],
      isActive = true,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Internship title is required' });
    }

    const internship = await Internship.create({
      organizationId: req.user.organizationId,
      title: title.trim(),
      description: description.trim(),
      bannerUrl: bannerUrl.trim(),
      buttonLabel: buttonLabel.trim() || 'Apply Now',
      deadline: deadline || null,
      notifyStaffIds: parseStaffIdsInput(notifyStaffIds),
      isActive: isActive === true || isActive === 'true',
      createdBy: req.user.userId,
    });

    const bannerFile = req.files?.bannerImage?.[0];
    if (bannerFile) {
      const fileId = await uploadBufferToGridFS(
        bannerFile.buffer,
        bannerFile.originalname,
        { organizationId: String(req.user.organizationId), internshipId: String(internship._id) },
        bannerFile.mimetype
      );
      internship.bannerGridFsId = fileId;
      internship.bannerMimeType = bannerFile.mimetype;
      internship.bannerUrl = `/api/public/internships/${internship._id}/banner`;
    }

    const attachmentFile = req.files?.attachmentFile?.[0];
    if (attachmentFile) {
      const fileId = await uploadBufferToGridFS(
        attachmentFile.buffer,
        attachmentFile.originalname,
        { organizationId: String(req.user.organizationId), internshipId: String(internship._id) },
        attachmentFile.mimetype
      );
      internship.attachmentGridFsId = fileId;
      internship.attachmentFileName = attachmentFile.originalname;
      internship.attachmentMimeType = attachmentFile.mimetype;
      internship.attachmentFileSize = attachmentFile.size;
      internship.attachmentUrl = `/api/public/internships/${internship._id}/file`;
    }

    if (bannerFile || attachmentFile) {
      await internship.save();
    }

    await logActivity({
      req,
      actionType: 'CREATE',
      module: 'Internship',
      entityId: internship._id,
      description: `Created internship "${internship.title}"`,
    });

    return res.status(201).json({
      success: true,
      message: 'Internship created',
      data: { internship },
    });
  } catch (error) {
    return next(error);
  }
}

async function updateInternship(req, res, next) {
  try {
    const internship = await Internship.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!internship) {
      return res.status(404).json({ success: false, message: 'Internship not found' });
    }

    for (const key of ['title', 'description', 'bannerUrl', 'buttonLabel']) {
      if (req.body[key] !== undefined) internship[key] = req.body[key];
    }
    if (req.body.notifyStaffIds !== undefined) {
      internship.notifyStaffIds = parseStaffIdsInput(req.body.notifyStaffIds);
    }
    if (req.body.isActive !== undefined) {
      internship.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }
    if (req.body.deadline !== undefined) internship.deadline = req.body.deadline || null;

    const bannerFile = req.files?.bannerImage?.[0];
    if (bannerFile) {
      const oldBannerId = internship.bannerGridFsId;
      const newBannerId = await uploadBufferToGridFS(
        bannerFile.buffer,
        bannerFile.originalname,
        { organizationId: String(req.user.organizationId), internshipId: String(internship._id) },
        bannerFile.mimetype
      );
      internship.bannerGridFsId = newBannerId;
      internship.bannerMimeType = bannerFile.mimetype;
      internship.bannerUrl = `/api/public/internships/${internship._id}/banner`;
      await deleteGridFSFile(oldBannerId);
    }

    const attachmentFile = req.files?.attachmentFile?.[0];
    if (attachmentFile) {
      const oldFileId = internship.attachmentGridFsId;
      const newFileId = await uploadBufferToGridFS(
        attachmentFile.buffer,
        attachmentFile.originalname,
        { organizationId: String(req.user.organizationId), internshipId: String(internship._id) },
        attachmentFile.mimetype
      );
      internship.attachmentGridFsId = newFileId;
      internship.attachmentFileName = attachmentFile.originalname;
      internship.attachmentMimeType = attachmentFile.mimetype;
      internship.attachmentFileSize = attachmentFile.size;
      internship.attachmentUrl = `/api/public/internships/${internship._id}/file`;
      await deleteGridFSFile(oldFileId);
    }

    await internship.save();

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'Internship',
      entityId: internship._id,
      description: `Updated internship "${internship.title}"`,
    });

    return res.status(200).json({
      success: true,
      message: 'Internship updated',
      data: { internship },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteInternship(req, res, next) {
  try {
    const internship = await Internship.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!internship) {
      return res.status(404).json({ success: false, message: 'Internship not found' });
    }

    await logActivity({
      req,
      actionType: 'DELETE',
      module: 'Internship',
      entityId: internship._id,
      description: `Deleted internship "${internship.title}"`,
    });

    return res.status(200).json({ success: true, message: 'Internship deleted' });
  } catch (error) {
    return next(error);
  }
}

async function listApplications(req, res, next) {
  try {
    const filter = { organizationId: req.user.organizationId };
    if (req.query.internshipId) filter.internshipId = req.query.internshipId;
    if (req.query.status) filter.status = req.query.status;

    const applications = await InternshipApplication.find(filter)
      .populate('internshipId', 'title')
      .sort({ submittedAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { applications } });
  } catch (error) {
    return next(error);
  }
}

async function updateApplicationStatus(req, res, next) {
  try {
    const { status, adminNotes } = req.body;
    const valid = ['pending', 'reviewed', 'shortlisted', 'rejected', 'hired'];
    if (status && !valid.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid application status' });
    }

    const app = await InternshipApplication.findOne({
      _id: req.params.id,
      organizationId: req.user.organizationId,
    });
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (status !== undefined) app.status = status;
    if (adminNotes !== undefined) app.adminNotes = adminNotes;
    await app.save();

    await logActivity({
      req,
      actionType: 'STATUS_CHANGE',
      module: 'InternshipApplication',
      entityId: app._id,
      description: `Updated internship application (${app.candidateName}) status to ${app.status}`,
    });

    return res.status(200).json({
      success: true,
      message: 'Application updated',
      data: { application: app },
    });
  } catch (error) {
    return next(error);
  }
}

// ---------------- SITE PAGES / STATIC CONTENT ----------------

async function listSitePages(req, res, next) {
  try {
    const pages = await SitePage.find({ organizationId: req.user.organizationId })
      .populate('updatedBy', 'name email')
      .sort({ slug: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { pages } });
  } catch (error) {
    return next(error);
  }
}

async function upsertSitePage(req, res, next) {
  try {
    const { slug, title, content = '', isPublished = true } = req.body;
    if (!slug || !slug.trim() || !title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Slug and title are required' });
    }

    const normalizedSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const page = await SitePage.findOneAndUpdate(
      { organizationId: req.user.organizationId, slug: normalizedSlug },
      {
        $set: {
          title: title.trim(),
          content,
          isPublished: Boolean(isPublished),
          updatedBy: req.user.userId,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await logActivity({
      req,
      actionType: 'UPDATE',
      module: 'SitePage',
      entityId: page._id,
      description: `Saved site page "/${page.slug}" (${page.isPublished ? 'Published' : 'Draft'})`,
    });

    return res.status(200).json({ success: true, message: 'Site page saved', data: { page } });
  } catch (error) {
    return next(error);
  }
}

// ---------------- PUBLIC WEBSITE APIs ----------------

async function getPublicBanners(req, res, next) {
  try {
    const { organizationId, placement } = req.query;
    const now = new Date();
    const filter = {
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ],
    };
    if (organizationId) filter.organizationId = organizationId;
    if (placement) filter.placement = placement;

    const banners = await WebsiteBanner.find(filter).sort({ displayOrder: 1 }).lean();
    return res.status(200).json({ success: true, data: { banners } });
  } catch (error) {
    return next(error);
  }
}

async function streamBannerImage(req, res, next) {
  try {
    const banner = await WebsiteBanner.findById(req.params.id).lean();
    if (!banner || !banner.imageGridFsId) {
      return res.status(404).json({ success: false, message: 'Banner image not found' });
    }

    res.setHeader('Content-Type', banner.imageMimeType || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const stream = openGridFSDownloadStream(banner.imageGridFsId);
    stream.on('error', (err) => {
      if (/FileNotFound/i.test(err.message)) {
        return res.status(404).json({ success: false, message: 'Banner image not found' });
      }
      return next(err);
    });
    stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

async function getPublicInternships(req, res, next) {
  try {
    const { organizationId } = req.query;
    const filter = { isActive: true };
    if (organizationId) filter.organizationId = organizationId;

    const internships = await Internship.find(filter)
      .select('organizationId title description bannerUrl attachmentUrl attachmentFileName buttonLabel deadline createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { internships } });
  } catch (error) {
    return next(error);
  }
}

async function streamInternshipBanner(req, res, next) {
  try {
    const internship = await Internship.findById(req.params.id).lean();
    if (!internship || !internship.bannerGridFsId) {
      return res.status(404).json({ success: false, message: 'Internship banner not found' });
    }
    res.setHeader('Content-Type', internship.bannerMimeType || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const stream = openGridFSDownloadStream(internship.bannerGridFsId);
    stream.on('error', (err) => {
      if (/FileNotFound/i.test(err.message)) {
        return res.status(404).json({ success: false, message: 'Banner not found' });
      }
      return next(err);
    });
    stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

async function streamInternshipFile(req, res, next) {
  try {
    const internship = await Internship.findById(req.params.id).lean();
    if (!internship || !internship.attachmentGridFsId) {
      return res.status(404).json({ success: false, message: 'Internship file not found' });
    }
    const safeName = (internship.attachmentFileName || 'internship-file').replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', internship.attachmentMimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === 'true' ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    const stream = openGridFSDownloadStream(internship.attachmentGridFsId);
    stream.on('error', (err) => {
      if (/FileNotFound/i.test(err.message)) {
        return res.status(404).json({ success: false, message: 'File not found' });
      }
      return next(err);
    });
    stream.pipe(res);
  } catch (error) {
    return next(error);
  }
}

async function applyToInternship(req, res, next) {
  try {
    const { candidateName, candidateEmail, candidatePhone = '', resumeUrl = '', coverNote = '' } = req.body;
    if (!candidateName || !candidateEmail) {
      return res.status(400).json({
        success: false,
        message: 'candidateName and candidateEmail are required',
      });
    }

    const internship = await Internship.findOne({ _id: req.params.id, isActive: true }).lean();
    if (!internship) {
      return res.status(404).json({ success: false, message: 'Internship not found or closed' });
    }

    const application = await InternshipApplication.create({
      organizationId: internship.organizationId,
      internshipId: internship._id,
      candidateName: candidateName.trim(),
      candidateEmail: candidateEmail.trim().toLowerCase(),
      candidatePhone: candidatePhone.trim(),
      resumeUrl: resumeUrl.trim(),
      coverNote: coverNote.trim(),
      submittedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      data: { applicationId: application._id },
    });
  } catch (error) {
    return next(error);
  }
}

async function getPublicSitePage(req, res, next) {
  try {
    const filter = {
      slug: String(req.params.slug || '').toLowerCase(),
      isPublished: true,
    };
    if (req.query.organizationId) filter.organizationId = req.query.organizationId;

    const page = await SitePage.findOne(filter).select('slug title content updatedAt').lean();
    if (!page) {
      return res.status(404).json({ success: false, message: 'Page not found' });
    }

    return res.status(200).json({ success: true, data: { page } });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listBanners,
  createBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
  listInternships,
  createInternship,
  updateInternship,
  deleteInternship,
  listApplications,
  updateApplicationStatus,
  listSitePages,
  upsertSitePage,
  getPublicBanners,
  streamBannerImage,
  getPublicInternships,
  streamInternshipBanner,
  streamInternshipFile,
  applyToInternship,
  getPublicSitePage,
};
