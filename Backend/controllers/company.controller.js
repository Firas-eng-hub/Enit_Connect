const bcrypt = require("bcrypt");
const location = require("../config/geocoder.config");
const nodemailer = require("../config/nodemailer.config");
const { removeAccount } = require("../helpers/account-removal");
const documentFiles = require("../helpers/document-files");
const { REGISTERED, tellOwner } = require("../helpers/registration");
const { openSession } = require("../helpers/session");
const { companyRepository, offerRepository, studentRepository, adminRepository } = require("../repositories");
const { serverError } = require("../utils/http");
const { parseLimit, parseOffset } = require("../utils/pagination");
const { passwordMatches } = require("../utils/password");
const { isUuid, pickAllowed } = require("../utils/validation");
const { generateVerificationCode, getVerificationExpiry } = require("../utils/verification");

const mapCompanyRow = (row) => ({
  name: row.name,
  email: row.email,
  status: row.status,
  country: row.country,
  city: row.city,
  address: row.address,
  phone: row.phone,
  website: row.website,
  logo: row.logo,
  about: row.about,
  latitude: row.latitude,
  longitude: row.longitude,
  id: row.id,
  _id: row.id,
});

exports.getUserInfo = async (req, res) => {
  if (!req.params.id || !isUuid(req.params.id)) {
    return res.status(400).send({ message: "Invalid student id." });
  }

  try {
    // Contact details are only disclosed to the student themselves, a company
    // the student applied to, or an admin.
    const isSelf = String(req.id) === String(req.params.id);
    if (!isSelf && !(await offerRepository.hasCandidacyForCompany(req.id, req.params.id))) {
      const admin = await adminRepository.findById(req.id);
      if (!admin) {
        return res.status(403).send({ message: "Forbidden." });
      }
    }

    const student = await studentRepository.findById(req.params.id);
    if (!student) {
      return res.status(404).send({ message: "User Not found." });
    }
    return res.status(200).send({
      firstname: student.firstname,
      lastname: student.lastname,
      email: student.email,
      country: student.country,
      city: student.city,
      address: student.address,
      phone: student.phone,
      type: student.type,
      workAt: student.work_at,
      class: student.class,
      promotion: student.promotion,
      linkedin: student.linkedin,
      picture: student.picture,
      aboutme: student.aboutme,
      latitude: student.latitude,
      longitude: student.longitude,
    });
  } catch (err) {
    serverError(res, err);
  }
};

/** The account waits for its email confirmation, then for an admin (helpers/company-review.js). */
exports.signup = async (req, res) => {
  try {
    // Hash first, whatever happens next: a known address takes as long as a new one.
    const hash = await bcrypt.hash(req.body.password, 10);
    const existing = await companyRepository.findByEmail(req.body.email);
    if (existing) {
      tellOwner("company", existing);
      return res.status(201).send(REGISTERED);
    }

    const confirmationCode = generateVerificationCode();
    const company = await companyRepository.createCompany({
      name: req.body.name,
      email: req.body.email,
      password: hash,
      confirmationCode,
      verificationExpiresAt: getVerificationExpiry(),
      country: req.body.country,
      address: req.body.address,
      city: req.body.city,
      website: req.body.website,
      phone: req.body.phone,
      about: req.body.about,
      status: "Pending",
    });
    res.status(201).send(REGISTERED);

    nodemailer.sendConfirmationEmail(company.name, company.email, confirmationCode);
    return location.locateInBackground(companyRepository, company.id, company);
  } catch (err) {
    console.error("Company signup failed:", err);
    if (res.headersSent) return undefined;
    return res.status(500).send({ message: "Registration failed. Please try again later." });
  }
};

exports.signin = async (req, res) => {
  try {
    const company = await companyRepository.findByEmail(req.body.email);
    if (!(await passwordMatches(req.body.password, company))) {
      return res.status(401).send({ message: "Invalid email or password." });
    }

    // Account status is only disclosed AFTER the password is proven. Checking
    // it first turned this endpoint into an account-existence oracle.
    if (company.status === "Review") {
      return res.status(403).send({
        message: "ENIT still has to approve your company account. We'll email you when it's open.",
        code: "waiting_for_approval",
      });
    }
    if (company.status !== "Active") {
      return res.status(401).send({ message: "Pending Account. Please Verify Your Email!", code: "unverified" });
    }

    await openSession(res, company, "company");
    return res.status(200).send({ id: company.id, email: company.email, name: company.name, userType: "company" });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.getByKey = async (req, res) => {
  const allowed = {
    name: "name",
    email: "email",
    country: "country",
    city: "city",
    address: "address",
    phone: "phone",
    website: "website",
  };
  const column = pickAllowed(allowed, req.query.property);
  if (!column || !req.query.key) {
    return res.status(400).send({ message: "Invalid search parameters." });
  }

  try {
    const docs = await companyRepository.searchByKey(column, req.query.key, {
      limit: parseLimit(req.query.limit, 50, 100),
      offset: parseOffset(req.query.offset),
      activeOnly: true,
    });
    const response = docs.map(mapCompanyRow);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getByName = async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!q || q.length > 100) {
    return res.status(400).send({ message: "Search query is required." });
  }

  try {
    const docs = await companyRepository.searchByName(q, {
      limit: parseLimit(req.query.limit, 20, 50),
      activeOnly: true,
    });
    res.status(200).send(docs.map(mapCompanyRow));
  } catch (err) {
    serverError(res, err);
  }
};

exports.getCompanyById = async (req, res) => {
  if (!isUuid(req.query.id)) {
    return res.status(400).send({ message: "Invalid company id." });
  }

  try {
    const company = await companyRepository.findById(req.query.id);
    // Companies that aren't approved yet are only visible to admins, in the admin area.
    if (!company || company.status !== "Active") {
      return res.status(404).send({ message: "Company Not found." });
    }

    const offers = await offerRepository.listOffersByCompany(company.id);
    const response = offers.map((offer) => offerRepository.mapOfferRow(offer, []));
    return res.status(200).send({
      id: company.id,
      name: company.name,
      email: company.email,
      status: company.status,
      country: company.country,
      city: company.city,
      address: company.address,
      phone: company.phone,
      website: company.website,
      logo: company.logo,
      about: company.about,
      offers: response,
    });
  } catch (err) {
    serverError(res, err);
  }
};

exports.getCompanyLocations = async (req, res) => {
  const allowed = {
    country: "country",
    city: "city",
    name: "name",
  };
  const column = pickAllowed(allowed, req.query.property);
  if (!column || !req.query.key) {
    return res.status(400).send({ message: "Invalid search parameters." });
  }

  try {
    const docs = await companyRepository.searchByKey(column, req.query.key, {
      limit: parseLimit(req.query.limit, 200, 500),
      offset: parseOffset(req.query.offset),
      activeOnly: true,
    });
    const response = docs.map((doc) => ({
      lat: doc.latitude,
      lng: doc.longitude,
      name: doc.name,
      url: `${process.env.BASE_URL}/company/${doc.id}`,
    }));
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.updateCompany = async (req, res) => {
  try {
    // Always act on the authenticated company; never trust a client-supplied id.
    const companyId = req.id;
    if (!isUuid(companyId)) {
      return res.status(400).send({ message: "Invalid company id." });
    }
    const updated = await companyRepository.updateCompany(companyId, {
      name: req.body.name,
      country: req.body.country,
      city: req.body.city,
      address: req.body.address,
      phone: req.body.phone,
      website: req.body.website,
      about: req.body.about,
    });
    if (!updated) {
      return res.status(404).send({ message: "Company Not found." });
    }
    res.status(200).send({ message: "Company updated" });
  } catch (err) {
    console.error(err);
    serverError(res, err);
  }
};

/** The route already checked that the logo is the company's own (authJwt.isSelf). */
exports.updateLogo = async (req, res) => {
  if (!req.file) return res.status(400).send({ message: "No file uploaded." });
  try {
    const previous = await companyRepository.updateLogo(req.id, documentFiles.buildUploadLink(req.file.filename));
    documentFiles.removeFiles([previous]);
    return res.status(200).send({ message: "Company updated" });
  } catch (err) {
    documentFiles.safeUnlinkPath(req.file.path);
    return serverError(res, err);
  }
};

exports.deleteCompany = async (req, res) => {
  if (req.id !== req.params.id) {
    return res.status(404).send({ message: "Unauthorized!" });
  }
  try {
    const deleted = await removeAccount("company", req.id);
    if (!deleted) {
      return res.status(404).send({ message: "Company Not found." });
    }
    return res.status(200).send({ message: "Company deleted" });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.getAllCompanies = async (req, res) => {
  try {
    const companies = await companyRepository.listPage({
      limit: parseLimit(req.query.limit, 200, 500),
      offset: parseOffset(req.query.offset),
      activeOnly: true,
    });
    const response = companies.map(mapCompanyRow);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};
