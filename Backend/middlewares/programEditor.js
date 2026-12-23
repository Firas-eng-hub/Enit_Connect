const { studentRepository } = require("../repositories");
const { serverError } = require("../utils/http");

/**
 * The programs section has a single editor, named by PROGRAM_EDITOR_EMAIL. Unset means nobody
 * can edit. The address is compared with the stored, verified account, never with the token.
 */
const canEditPrograms = (student) => {
  const editor = (process.env.PROGRAM_EDITOR_EMAIL || "").trim().toLowerCase();
  return Boolean(editor) && student?.status === "Active" && String(student.email).trim().toLowerCase() === editor;
};

/** Runs after authJwt.isStudent. */
const requireProgramEditor = async (req, res, next) => {
  try {
    const student = await studentRepository.findById(req.id);
    if (canEditPrograms(student)) return next();
    return res.status(403).send({ message: "Only the programs editor can change this.", code: "not_editor" });
  } catch (err) {
    return serverError(res, err);
  }
};

module.exports = { canEditPrograms, requireProgramEditor };
