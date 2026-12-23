const express = require("express");
const router = express.Router();

const { authJwt, validation } = require("../middlewares");
const { requireProgramEditor } = require("../middlewares/programEditor");
const programUpload = require("../helpers/program-upload");
const controller = require("../controllers/program.controller");

const { validate, schemas } = validation;
const byId = validate(schemas.uuidParam, "params");

router.use(authJwt.verifyToken, authJwt.isStudent);

// Every student: published guides
router.get("/", controller.listPrograms);
router.get("/pages/:id", byId, controller.getPage);

// The programs editor only (PROGRAM_EDITOR_EMAIL): everything under /manage
router.use("/manage", requireProgramEditor);
router.get("/manage", controller.listDrafts);
router.post("/manage/files", programUpload, controller.uploadFile);

router.post("/manage/programs", validate(schemas.programCreate), controller.createProgram);
router.put("/manage/programs/order", validate(schemas.programOrder), controller.orderPrograms);
router.patch("/manage/programs/:id", byId, validate(schemas.programUpdate), controller.updateProgram);
router.delete("/manage/programs/:id", byId, controller.deleteProgram);
router.post("/manage/programs/:id/pages", byId, validate(schemas.programPageCreate), controller.createPage);
router.put("/manage/programs/:id/pages/order", byId, validate(schemas.programOrder), controller.orderPages);

router.get("/manage/pages/:id", byId, controller.getDraft);
router.put("/manage/pages/:id", byId, validate(schemas.programPageSave), controller.savePage);
router.post("/manage/pages/:id/unpublish", byId, controller.unpublishPage);
router.delete("/manage/pages/:id", byId, controller.deletePage);

module.exports = router;
