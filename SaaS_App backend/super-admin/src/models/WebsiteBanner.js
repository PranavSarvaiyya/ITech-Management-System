const mongoose = require('mongoose');

const websiteBannerSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    placement: {
      type: String,
      enum: ['hero', 'offer'],
      default: 'hero',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    imageGridFsId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    imageMimeType: {
      type: String,
      default: '',
    },
    targetUrl: {
      type: String,
      trim: true,
      default: '',
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

websiteBannerSchema.index({ organizationId: 1, placement: 1, displayOrder: 1 });

module.exports = mongoose.model('WebsiteBanner', websiteBannerSchema);
