const Course = require('../models/Course');
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
const StudentFee = require('../models/StudentFee');
const FeeAllocation = require('../models/FeeAllocation');
const PaymentTransaction = require('../models/PaymentTransaction');

/**
 * Recalculate a student's verified amountPaid, balance, and fee status for a course.
 * Only PaymentTransaction records with status === 'success' count toward amountPaid.
 */
async function recalculateStudentFee(organizationId, studentId, courseId) {
  const [course, existingFee, verifiedTxns] = await Promise.all([
    Course.findOne({ _id: courseId, organizationId }).lean(),
    StudentFee.findOne({ organizationId, studentId, courseId }),
    PaymentTransaction.find({
      organizationId,
      studentId,
      courseId,
      status: 'success',
    })
      .select('amount')
      .lean(),
  ]);

  const amountPaid = verifiedTxns.reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const standardPrice = course?.price ?? 0;
  const currency = course?.currency || 'INR';

  let feeDoc = existingFee;
  if (!feeDoc) {
    feeDoc = new StudentFee({
      organizationId,
      studentId,
      courseId,
      originalFee: standardPrice,
      discountAmount: 0,
      finalPayable: standardPrice,
      currency,
    });
  } else if (
    (feeDoc.revisionHistory || []).length === 0 &&
    (feeDoc.discountAmount || 0) === 0 &&
    feeDoc.originalFee !== standardPrice
  ) {
    // Sync un-revised StudentFee with updated Course.price
    feeDoc.originalFee = standardPrice;
    feeDoc.finalPayable = standardPrice;
    feeDoc.currency = currency;
  }

  const finalPayable = Math.max(0, feeDoc.finalPayable);
  const balance = Math.max(0, finalPayable - amountPaid);

  let status = 'unpaid';
  if (finalPayable === 0 && feeDoc.originalFee > 0) {
    status = 'waived';
  } else if (amountPaid >= finalPayable) {
    status = 'paid';
  } else if (amountPaid > 0) {
    status = 'partial';
  }

  feeDoc.amountPaid = amountPaid;
  feeDoc.balance = balance;
  feeDoc.status = status;
  await feeDoc.save();

  return feeDoc.toObject();
}

/**
 * Compute automatic proportional topic-level unlock status for a student in a course.
 * Unlock is strictly proportional to (amountPaid / finalPayable) across ordered active topics.
 * Chapters inherit their parent topic's unlock status.
 */
async function computeCourseAccess(organizationId, studentId, courseId) {
  const [feeSummary, topics, chapters] = await Promise.all([
    recalculateStudentFee(organizationId, studentId, courseId),
    Topic.find({ organizationId, courseId, isActive: true }).sort({ displayOrder: 1 }).lean(),
    Chapter.find({ organizationId, courseId, isActive: true }).sort({ displayOrder: 1 }).lean(),
  ]);

  const amountPaid = Number(feeSummary.amountPaid || 0);
  const finalPayable = Number(feeSummary.finalPayable || 0);
  const paidPercentage =
    finalPayable > 0 ? Math.min(100, Math.round((amountPaid / finalPayable) * 100)) : 100;

  const totalTopics = topics.length;
  const unlockedTopicCount =
    finalPayable === 0 ? totalTopics : Math.floor((paidPercentage / 100) * totalTopics);

  const chaptersByTopic = new Map();
  for (const ch of chapters) {
    const key = String(ch.topicId);
    if (!chaptersByTopic.has(key)) chaptersByTopic.set(key, []);
    chaptersByTopic.get(key).push(ch);
  }

  const unlockedTopicIds = new Set();
  const unlockedChapterIds = new Set();

  const topicsAccess = topics.map((topic, idx) => {
    const unlockPercentage =
      totalTopics > 0 ? Math.round(((idx + 1) / totalTopics) * 100) : 0;
    const requiredAmount = Math.round((unlockPercentage / 100) * finalPayable);
    const topicUnlocked = finalPayable === 0 || idx < unlockedTopicCount;
    if (topicUnlocked) unlockedTopicIds.add(String(topic._id));

    const topicChapters = (chaptersByTopic.get(String(topic._id)) || []).map((ch) => {
      if (topicUnlocked) unlockedChapterIds.add(String(ch._id));

      return {
        chapterId: ch._id,
        name: ch.name,
        isUnlocked: topicUnlocked,
        requiredAmount,
        remainingToUnlock: topicUnlocked ? 0 : Math.max(0, requiredAmount - amountPaid),
        thresholdType: 'percentage',
        unlockPercentage,
        hasOverride: false,
      };
    });

    return {
      topicId: topic._id,
      name: topic.name,
      isUnlocked: topicUnlocked,
      requiredAmount,
      remainingToUnlock: topicUnlocked ? 0 : Math.max(0, requiredAmount - amountPaid),
      thresholdType: 'percentage',
      unlockPercentage,
      chapters: topicChapters,
    };
  });

  return {
    feeSummary: {
      ...feeSummary,
      paidPercentage,
      unlockedTopicCount,
      totalTopics,
    },
    topicsAccess,
    unlockedTopicIds,
    unlockedChapterIds,
  };
}

module.exports = {
  recalculateStudentFee,
  computeCourseAccess,
};
