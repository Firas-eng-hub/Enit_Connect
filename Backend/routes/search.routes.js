const router = require("express").Router();
const controller = require("../controllers/search.controller");
const { authJwt } = require("../middlewares");

// Advanced offer search
router.get(
    "/offers/advanced",
    [authJwt.verifyAccount],
    controller.searchAdvanced
);

// Saved searches CRUD
router.get(
    "/saved",
    [authJwt.verifyAccount],
    controller.listSavedSearches
);

router.post(
    "/saved",
    [authJwt.verifyAccount],
    controller.createSavedSearch
);

router.patch(
    "/saved/:id",
    [authJwt.verifyAccount],
    controller.updateSavedSearch
);

router.delete(
    "/saved/:id",
    [authJwt.verifyAccount],
    controller.deleteSavedSearch
);

module.exports = router;
