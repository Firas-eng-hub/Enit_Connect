const { companyRepository } = require("../repositories");
const { serverError } = require("../utils/http");

/**
 * Two companies can't share a name. Whether the email address is taken is never said here: the
 * controller gives the same answer either way.
 */
exports.checkCompanyName = async (req, res, next) => {
  try {
    if (await companyRepository.findByName(req.body.name)) {
      return res.status(400).send({ message: "A company with this name is already registered.", code: "name_taken" });
    }
    return next();
  } catch (err) {
    return serverError(res, err);
  }
};
