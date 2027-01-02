const accountRemovalRepository = require("./accountRemoval.repository");
const adminRepository = require("./admin.repository");
const adminAuditRepository = require("./adminAudit.repository");
const adminLoginCodeRepository = require("./adminLoginCode.repository");
const emailVerificationRepository = require("./emailVerification.repository");
const fileAccessRepository = require("./fileAccess.repository");
const revokedSessionRepository = require("./revokedSession.repository");
const studentRepository = require("./student.repository");
const companyRepository = require("./company.repository");
const offerRepository = require("./offer.repository");
const applicationRepository = require("./application.repository");
const applicationViewRepository = require("./applicationView.repository");
const documentRepository = require("./document.repository");
const studentDocumentRepository = require("./studentDocument.repository");
const documentVersionRepository = require("./documentVersion.repository");
const documentAuditRepository = require("./documentAudit.repository");
const postRepository = require("./post.repository");
const newsRepository = require("./news.repository");
const partnerRepository = require("./partner.repository");
const messageRepository = require("./message.repository");
const mailRepository = require("./mail.repository");
const notificationRepository = require("./notification.repository");
const announcementRepository = require("./announcement.repository");
const pushSubscriptionRepository = require("./pushSubscription.repository");
const refreshTokenRepository = require("./refreshToken.repository");
const passwordResetRepository = require("./passwordReset.repository");
const mentoringRepository = require("./mentoring.repository");
const statsRepository = require("./stats.repository");
const matchingRepository = require("./matching.repository");
const offerViewRepository = require("./offerView.repository");
const savedSearchRepository = require("./savedSearch.repository");
const companyStatsRepository = require("./companyStats.repository");
const studentMapRepository = require("./studentMap.repository");
const programRepository = require("./program.repository");
const reminderRepository = require("./reminder.repository");

module.exports = {
  accountRemovalRepository,
  adminRepository,
  adminAuditRepository,
  adminLoginCodeRepository,
  emailVerificationRepository,
  fileAccessRepository,
  revokedSessionRepository,
  studentRepository,
  studentMapRepository,
  companyRepository,
  offerRepository,
  applicationRepository,
  applicationViewRepository,
  documentRepository,
  studentDocumentRepository,
  documentVersionRepository,
  documentAuditRepository,
  postRepository,
  newsRepository,
  partnerRepository,
  messageRepository,
  mailRepository,
  notificationRepository,
  announcementRepository,
  pushSubscriptionRepository,
  refreshTokenRepository,
  passwordResetRepository,
  mentoringRepository,
  statsRepository,
  matchingRepository,
  offerViewRepository,
  savedSearchRepository,
  companyStatsRepository,
  programRepository,
  reminderRepository,
};
