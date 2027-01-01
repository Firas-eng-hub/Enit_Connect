const express = require("express");
const router = express.Router();
const rateLimit = require('express-rate-limit');

const { authJwt } = require("../middlewares");
const { validation } = require("../middlewares");
const controller = require("../controllers/admin.controller");
const resources = require("../controllers/resource.controller");
const partnerController = require("../controllers/partner.controller");
const notifications = require("../controllers/notification.controller");
const newsdoc = require('../helpers/newsdoc');
const adminDocumentUpload = require("../helpers/admin-document-upload");
const partnerLogoUpload = require("../helpers/partner-logo-upload");

// Public contact form: tight per-IP limit to stop inbox flooding
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many messages, please try again later.' },
});

// Rate limiter for admin authentication (stricter)
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3, // Only 3 attempts for admin
  message: 'Too many admin login attempts, please try again later.',
  skipSuccessfulRequests: true,
});

//Login Admin with validation
router.post("/", adminAuthLimiter, validation.sqlInjectionCheck, validation.validate(validation.schemas.login), controller.signin);
router.post("/login", adminAuthLimiter, validation.sqlInjectionCheck, validation.validate(validation.schemas.login), controller.signin);
//Get All Students
router.get("/allstudents", authJwt.verifyToken, authJwt.isAdmin, controller.getAllStudents);
//Get All Companies
router.get("/allcompanies", authJwt.verifyToken, authJwt.isAdmin, controller.getAllCompanies);
//Get Students by key
router.get("/search/student", authJwt.verifyToken, authJwt.isAdmin, controller.getStudentsByKey);
//Get Companies by key
router.get("/search/company", authJwt.verifyToken, authJwt.isAdmin, controller.getCompaniesByKey);
//Browse users with pagination + search
router.get("/users", authJwt.verifyToken, authJwt.isAdmin, controller.getUsersForBrowse);
//Admin Notifications
router.get("/notifications", authJwt.verifyToken, authJwt.isAdmin, notifications.getAdminNotifications);
router.get("/notifications/unread-count", authJwt.verifyToken, authJwt.isAdmin, notifications.getAdminUnreadCount);
router.patch("/notifications/read-all", authJwt.verifyToken, authJwt.isAdmin, notifications.markAdminReadAll);
router.patch("/notifications/:id/read", authJwt.verifyToken, authJwt.isAdmin, notifications.markAdminRead);
router.delete("/notifications/:id", authJwt.verifyToken, authJwt.isAdmin, notifications.deleteAdminNotification);
//SSE Notification stream
router.get("/notifications/subscribe", authJwt.verifyToken, authJwt.isAdmin, notifications.subscribeAdmin);
//Send Email
router.post("/contact", authJwt.verifyToken, authJwt.isAdmin, controller.sendEmail);
router.post("/email", authJwt.verifyToken, authJwt.isAdmin, controller.sendEmail);
//Delete Students from database
router.post("/student/delete", authJwt.verifyToken, authJwt.isAdmin, controller.deleteStudents);
//Delete Companies from database
router.post("/company/delete", authJwt.verifyToken, authJwt.isAdmin, controller.deleteCompanies);
//Get Student informations by ID
router.get("/student/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), controller.getStudentById);
//Add Students
router.post("/student/add", authJwt.verifyToken, authJwt.isAdmin, controller.addStudents);
//Add Companies
router.post("/company/add", authJwt.verifyToken, authJwt.isAdmin, controller.addCompany);
//Update Student informations with validation
router.patch("/student/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), validation.sqlInjectionCheck, validation.validate(validation.schemas.updateStudent), controller.updateStudent);
//Set a student account to Student or Alumni
router.patch("/student/:id/type", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), validation.validate(validation.schemas.accountTypeUpdate), controller.updateStudentType);
//Delete Student from database with UUID validation
router.delete("/student/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), controller.deleteStudent);
//Get Company informations by ID with UUID validation
router.get("/company/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), controller.getCompanyById);
//Edit Company informations with validation
router.patch("/company/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), validation.sqlInjectionCheck, validation.validate(validation.schemas.updateCompany), controller.updateCompany);
//Delete Company from database with UUID validation
router.delete("/company/:id", authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), controller.deleteCompany);
//Resources: files published for students and companies
const admin = [authJwt.verifyToken, authJwt.isAdmin];
const byId = validation.validate(validation.schemas.uuidParam, 'params');
router.get("/documents", ...admin, resources.listAll);
router.post("/documents", ...admin, adminDocumentUpload, resources.create);
router.patch("/documents/:id", ...admin, byId, validation.validate(validation.schemas.documentAudience), resources.setAudience);
router.delete("/documents/:id", ...admin, byId, resources.remove);
//Receive message
router.post('/message', contactLimiter, validation.validate(validation.schemas.contactMessage), controller.saveMessage);
//Get messages
router.get('/message', authJwt.verifyToken, authJwt.isAdmin, controller.getMessage);
//Mark message read/unread with UUID validation
router.patch('/message/:id/read', authJwt.verifyToken, authJwt.isAdmin, validation.validate(validation.schemas.uuidParam, 'params'), controller.markMessageRead);
//Archive/unarchive message
router.patch('/message/:id/archive', authJwt.verifyToken, authJwt.isAdmin, controller.archiveMessage);
//Bulk update messages
router.patch('/message/bulk', authJwt.verifyToken, authJwt.isAdmin, controller.bulkUpdateMessages);
//Mark all as read/unread
router.patch('/message/read-all', authJwt.verifyToken, authJwt.isAdmin, controller.markAllMessagesRead);
router.patch('/message/unread-all', authJwt.verifyToken, authJwt.isAdmin, controller.markAllMessagesUnread);
//Get number of unread messages
router.get('/nbmessage', authJwt.verifyToken, authJwt.isAdmin, controller.getNbMessage);
//Delete message
router.delete('/message/:id', authJwt.verifyToken, authJwt.isAdmin, controller.deleteMessage);
//Delete news
router.delete('/news/:id', authJwt.verifyToken, authJwt.isAdmin, controller.deleteNews);
//Add news
router.post('/news', authJwt.verifyToken, authJwt.isAdmin, controller.addNews);
//Update news
router.patch('/news/:id', authJwt.verifyToken, authJwt.isAdmin, controller.updateNews);
//Save docs for news
router.post('/newsdoc', authJwt.verifyToken, authJwt.isAdmin, newsdoc, controller.newsDoc);
//Get news
router.get('/news', controller.getNews);

// Partners (public read + admin management)
router.get('/partners', partnerController.listPartners);
router.post(
  '/partners/upload',
  authJwt.verifyToken,
  authJwt.isAdmin,
  partnerLogoUpload,
  partnerController.uploadPartnerLogo
);
router.post(
  '/partners',
  authJwt.verifyToken,
  authJwt.isAdmin,
  validation.sqlInjectionCheck,
  validation.validate(validation.schemas.createPartner),
  partnerController.createPartner
);
router.delete(
  '/partners/:id',
  authJwt.verifyToken,
  authJwt.isAdmin,
  validation.validate(validation.schemas.uuidParam, 'params'),
  partnerController.deletePartner
);


module.exports = router;
