const adminRepository = require("./admin.repository");
const studentRepository = require("./student.repository");
const companyRepository = require("./company.repository");
const offerRepository = require("./offer.repository");
const applicationRepository = require("./application.repository");
const applicationViewRepository = require("./applicationView.repository");
const documentRepository = require("./document.repository");
const documentAccessRepository = require("./documentAccess.repository");
const documentShareRepository = require("./documentShare.repository");
const documentRequestRepository = require("./documentRequest.repository");
const documentVersionRepository = require("./documentVersion.repository");
const documentAuditRepository = require("./documentAudit.repository");
const postRepository = require("./post.repository");
const newsRepository = require("./news.repository");
const partnerRepository = require("./partner.repository");
const messageRepository = require("./message.repository");
const mailRepository = require("./mail.repository");
const notificationRepository = require("./notification.repository");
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

module.exports = {
  adminRepository,
  studentRepository,
  studentMapRepository,
  companyRepository,
  offerRepository,
  applicationRepository,
  applicationViewRepository,
  documentRepository,
  documentAccessRepository,
  documentShareRepository,
  documentRequestRepository,
  documentVersionRepository,
  documentAuditRepository,
  postRepository,
  newsRepository,
  partnerRepository,
  messageRepository,
  mailRepository,
  notificationRepository,
  refreshTokenRepository,
  passwordResetRepository,
  mentoringRepository,
  statsRepository,
  matchingRepository,
  offerViewRepository,
  savedSearchRepository,
  companyStatsRepository,
  programRepository,
};
