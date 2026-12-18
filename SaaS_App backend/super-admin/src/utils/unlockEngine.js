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

function resolveRequiredAmount(rule, finalPayable) {
  if (!rule || !rule.isActive) return 0;
  if (rule.thresholdType === 'amount') {
    return Math.max(0, Number(rule.unlockThresholdAmount || 0));
  }
  const pct = Math.min(100, Math.max(0, Number(rule.unlockPercentage || 0)));
  return Math.round((pct / 100) * finalPayable);
}

/**
 * Compute progressive topic-level and chapter-level unlock status for a student in a course.
 */
async function computeCourseAccess(organizationId, studentId, courseId) {
  const [feeSummary, topics, chapters, allocations] = await Promise.all([
    recalculateStudentFee(organizationId, studentId, courseId),
    Topic.find({ organizationId, courseId, isActive: true }).sort({ displayOrder: 1 }).lean(),
    Chapter.find({ organizationId, courseId, isActive: true }).sort({ displayOrder: 1 }).lean(),
    FeeAllocation.find({ organizationId, courseId, isActive: true }).lean(),
  ]);

  const amountPaid = feeSummary.amountPaid || 0;
  const finalPayable = feeSummary.finalPayable || 0;

  const topicRuleMap = new Map();
  const chapterRuleMap = new Map();
  for (const alloc of allocations) {
    if (alloc.chapterId) {
      chapterRuleMap.set(String(alloc.chapterId), alloc);
    } else {
      topicRuleMap.set(String(alloc.topicId), alloc);
    }
  }

  const chaptersByTopic = new Map();
  for (const ch of chapters) {
    const key = String(ch.topicId);
    if (!chaptersByTopic.has(key)) chaptersByTopic.set(key, []);
    chaptersByTopic.get(key).push(ch);
  }

  const unlockedTopicIds = new Set();
  const unlockedChapterIds = new Set();

  const topicsAccess = topics.map((topic) => {
    const tRule = topicRuleMap.get(String(topic._id));
    const topicRequired = resolveRequiredAmount(tRule, finalPayable);
    const topicUnlocked = finalPayable === 0 || amountPaid >= topicRequired;
    if (topicUnlocked) unlockedTopicIds.add(String(topic._id));

    const topicChapters = (chaptersByTopic.get(String(topic._id)) || []).map((ch) => {
      const cRule = chapterRuleMap.get(String(ch._id));
      const effectiveRule = cRule || tRule;
      const chapterRequired = resolveRequiredAmount(effectiveRule, finalPayable);
      const chapterUnlocked = finalPayable === 0 || amountPaid >= chapterRequired;
      if (chapterUnlocked) unlockedChapterIds.add(String(ch._id));

      return {
        chapterId: ch._id,
        name: ch.name,
        isUnlocked: chapterUnlocked,
        requiredAmount: chapterRequired,
        remainingToUnlock: Math.max(0, chapterRequired - amountPaid),
        thresholdType: effectiveRule?.thresholdType || 'percentage',
        unlockPercentage: effectiveRule?.unlockPercentage ?? 0,
        hasOverride: Boolean(cRule),
      };
    });

    return {
      topicId: topic._id,
      name: topic.name,
      isUnlocked: topicUnlocked,
      requiredAmount: topicRequired,
      remainingToUnlock: Math.max(0, topicRequired - amountPaid),
      thresholdType: tRule?.thresholdType || 'percentage',
      unlockPercentage: tRule?.unlockPercentage ?? 0,
      chapters: topicChapters,
    };
  });

  return {
    feeSummary,
    topicsAccess,
    unlockedTopicIds,
    unlockedChapterIds,
  };
}

module.exports = {
  recalculateStudentFee,
  computeCourseAccess,
};
