const express = require("express");
const router = express.Router();

const { authJwt } = require("../middlewares");
const { validation } = require("../middlewares");
const { offer } = require("../controllers");
const { publishOfferLimiter } = require("../middlewares/rateLimiters");

//Get All Offers
router.get("/", authJwt.verifyAccount, offer.getAll);
//Get All Offers of a company
router.get("/myoffers", authJwt.verifyToken, authJwt.isCompany, offer.getCompanyOffers);
//Get All candidacies of an offer
router.get("/candidacies", authJwt.verifyToken, authJwt.isCompany, offer.getCandidacies);
//Search for Offers by Property & Key
router.get("/search", authJwt.verifyAccount, offer.getByKey);
//Add Offer to Company with validation
router.post("/", authJwt.verifyToken, authJwt.isCompany, validation.sqlInjectionCheck, validation.validate(validation.schemas.createOffer), publishOfferLimiter, offer.addOffer);
//Get Offer by ID with UUID validation
router.get("/:id", authJwt.verifyAccount, validation.validate(validation.schemas.uuidParam, 'params'), offer.getOfferById);
//Edit Offer of Company with validation
router.patch("/", authJwt.verifyToken, authJwt.isCompany, validation.sqlInjectionCheck, validation.validate(validation.schemas.updateOffer), offer.updateOffer);
//Delete Offer of Company with UUID validation
router.delete("/", authJwt.verifyToken, authJwt.isCompany, offer.deleteOffre);
router.delete("/:id", authJwt.verifyToken, authJwt.isCompany, validation.validate(validation.schemas.uuidParam, 'params'), offer.deleteOffre);

module.exports = router;
