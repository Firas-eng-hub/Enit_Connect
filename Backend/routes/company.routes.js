const express = require("express");
const router = express.Router();
const rateLimit = require('express-rate-limit');

const { verifySignUp } = require("../middlewares");
const emailVerification = require("../controllers/emailVerification.controller");
const { authJwt } = require("../middlewares");
const { validation } = require("../middlewares");
const { company, offer } = require("../controllers");
const resources = require("../controllers/resource.controller");
const notificationRoutes = require("./notification.routes");
const storage = require('../helpers/storage');
const { resendCodeLimiter, signupLimiter, verifyLimiter } = require("../middlewares/rateLimiters");

// Rate limiter for authentication endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many authentication attempts, please try again later.',
  skipSuccessfulRequests: true,
});

//Register Company with validation
router.post("/signup", authLimiter, validation.sqlInjectionCheck, validation.validate(validation.schemas.companySignup), signupLimiter, verifySignUp.checkCompanyName, company.signup);
//Confirm Email with validation
router.post("/confirm", verifyLimiter, validation.sqlInjectionCheck, validation.validate(validation.schemas.emailVerification), emailVerification.confirm("company"));
router.post("/resend-confirmation", validation.validate(validation.schemas.resendCode), resendCodeLimiter, emailVerification.resend("company"));
//Login Company with validation
router.post("/login", authLimiter, validation.sqlInjectionCheck, validation.validate(validation.schemas.login), company.signin);
//Get Companies Locations
router.get("/location", authJwt.verifyAccount, company.getCompanyLocations);
//Search for Companies with Property and Key
router.get("/search", authJwt.verifyAccount, company.getByKey);
//Search for Companies by Name using String Similarity
router.get("/find", authJwt.verifyAccount, company.getByName);
//Company Notifications
router.use("/notifications", notificationRoutes("company", authJwt.isCompany));
//Get Company informations by ID
router.get("/info", authJwt.verifyAccount, company.getCompanyById);
//Edit Company informations with validation
router.patch("/update", authJwt.verifyToken, authJwt.isCompany, validation.sqlInjectionCheck, validation.validate(validation.schemas.updateCompany), company.updateCompany);
//Upload logo with UUID validation
router.post("/upload/:id", authJwt.verifyToken, authJwt.isCompany, validation.validate(validation.schemas.uuidParam, 'params'), authJwt.isSelf, storage, company.updateLogo);
//Delete Company from database with UUID validation
router.delete("/:id", authJwt.verifyToken, authJwt.isCompany, validation.validate(validation.schemas.uuidParam, 'params'), company.deleteCompany);
//Get Company's Offers with UUID validation
router.get("/:id/offers", authJwt.verifyAccount, validation.validate(validation.schemas.uuidParam, 'params'), offer.getCompanyOffers);
//Get User info with UUID validation
router.get("/user/:id", authJwt.verifyAccount, validation.validate(validation.schemas.uuidParam, 'params'), company.getUserInfo);
//Files published by admins
router.get("/resources", authJwt.verifyToken, authJwt.isCompany, resources.listForCompanies);

module.exports = router;
