const router = require("express").Router();
const controller = require("../controllers/search.controller");
const { authJwt, validation } = require("../middlewares");

// Advanced offer search
router.get(
    "/offers/advanced",
    [authJwt.verifyAccount],
    controller.searchAdvanced
);

router.get("/companies", [authJwt.verifyAccount], controller.listCompanies);

// Saved searches CRUD
router.get(
    "/saved",
    [authJwt.verifyAccount],
    controller.listSavedSearches
);

router.post(
    "/saved",
    [authJwt.verifyAccount, validation.validate(validation.schemas.savedSearch)],
    controller.createSavedSearch
);

router.patch(
    "/saved/:id",
    [authJwt.verifyAccount, validation.validate(validation.schemas.savedSearchUpdate)],
    controller.updateSavedSearch
);

router.delete(
    "/saved/:id",
    [authJwt.verifyAccount],
    controller.deleteSavedSearch
);

module.exports = router;
