const bcrypt = require("bcrypt");
const nodemailer = require("../config/nodemailer.config");
const location = require("../config/geocoder.config");
const applicationNotices = require("../helpers/application-notices");
const { removeAccount } = require("../helpers/account-removal");
const documentFiles = require("../helpers/document-files");
const { REGISTERED, tellOwner } = require("../helpers/registration");
const { openSession } = require("../helpers/session");
const { canEditPrograms } = require("../middlewares/programEditor");
const {
  studentRepository,
  applicationRepository,
  offerRepository,
  notificationRepository,
  adminRepository,
  companyRepository,
} = require("../repositories");
const { accountTypeForPromotion } = require("../utils/account-type");
const { runInBackground } = require("../utils/background");
const { tunisDay } = require("../utils/days");
const { serverError } = require("../utils/http");
const { parseLimit, parseOffset } = require("../utils/pagination");
const { passwordMatches } = require("../utils/password");
const { isUuid, pickAllowed } = require("../utils/validation");
const { generateVerificationCode, getVerificationExpiry } = require("../utils/verification");

const mapStudentRow = (row) => ({
  firstname: row.firstname,
  lastname: row.lastname,
  email: row.email,
  status: row.status,
  country: row.country,
  city: row.city,
  address: row.address,
  phone: row.phone,
  type: row.type,
  workAt: row.work_at,
  class: row.class,
  promotion: row.promotion,
  linkedin: row.linkedin,
  picture: row.picture,
  aboutme: row.aboutme,
  latitude: row.latitude,
  longitude: row.longitude,
  id: row.id,
  _id: row.id,
});

// Directory projection: deliberately omits the direct-contact and
// geolocation fields (email, phone, address, latitude, longitude) and the
// account status that mapStudentRow exposes. Used for listings and for other
// users' profiles, where no caller needs them.
const mapStudentDirectoryRow = (row) => ({
  firstname: row.firstname,
  lastname: row.lastname,
  country: row.country,
  city: row.city,
  type: row.type,
  workAt: row.work_at,
  class: row.class,
  promotion: row.promotion,
  linkedin: row.linkedin,
  picture: row.picture,
  aboutme: row.aboutme,
  id: row.id,
  _id: row.id,
});


// The chosen CV can't be sent. `code` lets the app show its own translated text.
const CV_FAILURES = {
  cv_missing: [404, "This CV is no longer in your documents."],
  cv_format: [400, "A CV has to be a PDF or Word file."],
  cv_blocked: [409, "This file is still being checked, or it didn't pass the check."],
};

exports.apply = async (req, res) => {
  try {
    const offer = await offerRepository.findById(req.params.id);
    if (!offer) {
      return res.status(404).send({ message: "Offer not found!" });
    }

    if (offer.apply_by && offer.apply_by < tunisDay()) {
      return res.status(409).send({ message: "Applications for this offer are closed.", code: "closed" });
    }

    // The snapshot keeps the application readable for the company if the account is deleted.
    const student = await studentRepository.findById(req.id);
    const { firstname, lastname, email, class: className, promotion, picture, type } = student;
    const application = await applicationRepository.apply({
      offerId: offer.id,
      studentId: req.id,
      body: req.body.body,
      cvId: req.body.cvId,
      extra: {
        ...(req.body.portfolioUrl ? { portfolioUrl: req.body.portfolioUrl } : {}),
        studentSnapshot: { firstname, lastname, email, class: className, promotion, picture, type },
      },
    });
    if (application.error) {
      const [status, message] = CV_FAILURES[application.error];
      return res.status(status).send({ message, code: application.error });
    }
    if (application.duplicate) {
      return res.status(409).send({
        message: "You already applied to this offer.",
        code: "duplicate",
        applicationId: application.id,
      });
    }

    await applicationNotices.applied(application.id);
    return res.status(200).send({
      message: "Application submitted successfully!",
      applicationId: application.id,
    });
  } catch (err) {
    return serverError(res, err, "Error applying to offer.");
  }
};

/** The route already checked that the picture is the student's own (authJwt.isSelf). */
exports.updatePicture = async (req, res) => {
  if (!req.file) return res.status(400).send({ message: "No file uploaded." });
  try {
    const previous = await studentRepository.updatePicture(req.id, documentFiles.buildUploadLink(req.file.filename));
    documentFiles.removeFiles([previous]);
    return res.status(200).send({ message: "User updated" });
  } catch (err) {
    documentFiles.safeUnlinkPath(req.file.path);
    return serverError(res, err);
  }
};

exports.signup = async (req, res) => {
  try {
    // Hash first, whatever happens next: a known address takes as long as a new one.
    const hash = await bcrypt.hash(req.body.password, 10);
    const existing = await studentRepository.findByEmail(req.body.email);
    if (existing) {
      tellOwner("student", existing);
      return res.status(201).send(REGISTERED);
    }

    const confirmationCode = generateVerificationCode();
    const student = await studentRepository.createStudent({
      firstname: req.body.firstname,
      lastname: req.body.lastname,
      email: req.body.email,
      password: hash,
      confirmationCode,
      verificationExpiresAt: getVerificationExpiry(),
      country: req.body.country,
      city: req.body.city,
      address: req.body.address,
      phone: req.body.phone,
      type: accountTypeForPromotion(req.body.promotion),
      class: req.body.class,
      promotion: req.body.promotion,
      linkedin: req.body.linkedin,
      aboutme: req.body.aboutme,
      status: "Pending",
    });
    res.status(201).send(REGISTERED);

    nodemailer.sendConfirmationEmail(student.firstname, student.email, confirmationCode);
    // Only the city leaves the app, never a student's address.
    location.locateInBackground(studentRepository, student.id, { city: student.city, country: student.country });
    return tellAdmins(student);
  } catch (err) {
    console.error("Student signup failed:", err);
    if (res.headersSent) return undefined;
    return res.status(500).send({ message: "Registration failed. Please try again later." });
  }
};

const tellAdmins = (student) => {
  const name = `${student.firstname} ${student.lastname}`;
  return runInBackground(
    adminRepository
      .listIds()
      .then((admins) =>
        notificationRepository.createMany(
          admins.map((recipientId) => ({
            recipientType: "admin",
            recipientId,
            title: "New student account",
            message: `${name} created a student account.`,
            extra: { key: "studentSignup", params: { name }, link: "/admin/search" },
          }))
        )
      )
      .catch((err) => console.warn("Student signup notifications failed:", err.message || err))
  );
};

exports.signin = async (req, res) => {
  try {
    const student = await studentRepository.findByEmail(req.body.email);
    if (!(await passwordMatches(req.body.password, student))) {
      return res.status(401).send({ message: "Invalid email or password." });
    }

    // Account status is only disclosed AFTER the password is proven. Checking
    // it first turned this endpoint into an account-existence oracle.
    if (student.status !== "Active") {
      return res.status(401).send({ message: "Pending Account. Please Verify Your Email!", code: "unverified" });
    }

    await openSession(res, student, "student");
    return res.status(200).send({
      id: student.id,
      email: student.email,
      name: `${student.firstname} ${student.lastname}`,
      accountType: student.type,
      canEditPrograms: canEditPrograms(student),
      userType: "student",
    });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.getLocation = (req, res) => {
  let query = req.query.q;
  query = query.replace(/\+/g, " ");
  location
    .geocodeText(query, "Tunisie", "FR")
    .then((result) => {
      res.status(200).send(result);
    })
    .catch(() => {
      res.status(500).send({ message: "err here" });
    });
};

exports.getByName = async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!q || q.length > 100) {
    return res.status(400).send({ message: "Missing search query." });
  }
  try {
    const docs = await studentRepository.searchByName(q, {
      limit: parseLimit(req.query.limit, 20, 50),
      activeOnly: true,
    });
    res.status(200).send(docs.map(mapStudentDirectoryRow));
  } catch (err) {
    serverError(res, err);
  }
};

exports.getByKey = async (req, res) => {
  const allowed = {
    firstname: "firstname",
    lastname: "lastname",
    country: "country",
    city: "city",
    class: "\"class\"",
    promotion: "promotion",
    type: "type",
  };
  const column = pickAllowed(allowed, req.query.property);
  if (!column || !req.query.key) {
    return res.status(400).send({ message: "Invalid search parameters." });
  }

  try {
    const docs = await studentRepository.searchByKey(column, req.query.key, {
      limit: parseLimit(req.query.limit, 50, 100),
      offset: parseOffset(req.query.offset),
      activeOnly: true,
    });
    const response = docs.map(mapStudentDirectoryRow);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getByFilters = async (req, res) => {
  const { country, city, promotion, class: className } = req.query;
  if (!country && !city && !promotion && !className) {
    return res.status(400).send({ message: "At least one filter is required" });
  }

  try {
    const docs = await studentRepository.searchByFilters(
      { country, city, promotion, className },
      {
        limit: parseLimit(req.query.limit, 50, 100),
        offset: parseOffset(req.query.offset),
        activeOnly: true,
      }
    );
    res.status(200).send(docs.map(mapStudentDirectoryRow));
  } catch (err) {
    serverError(res, err);
  }
};

exports.getCompaniesForBrowse = async (req, res) => {
  try {
    if (!isUuid(req.id)) {
      return res.status(401).send({ message: "Unauthorized!" });
    }

    const query = String(req.query.q || "").trim();
    const limit = parseLimit(req.query.limit, 24, 100);
    const offset = parseOffset(req.query.offset, 0);

    const { rows, total } = await companyRepository.listForStudentBrowse({
      query,
      limit,
      offset,
    });

    const data = rows.map((row) => ({
      id: row.id,
      _id: row.id,
      name: row.name,
      email: row.email,
      logo: row.logo,
    }));

    return res.status(200).send({
      data,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + data.length < total,
      },
    });
  } catch (err) {
    console.error("Browse companies failed:", err);
    return res.status(500).send({ message: "Failed to fetch companies." });
  }
};

exports.getStudentById = async (req, res) => {
  try {
    if (!isUuid(req.params.id)) {
      return res.status(400).send({ message: "Invalid student id." });
    }
    const student = await studentRepository.findById(req.params.id);
    if (!student) {
      return res.status(404).send({ message: "User Not found." });
    }
    const isSelf = String(req.id) === String(student.id);
    return res.status(200).send(isSelf ? mapStudentRow(student) : mapStudentDirectoryRow(student));
  } catch (err) {
    serverError(res, err);
  }
};

exports.updateStudent = async (req, res) => {
  if (!isUuid(req.params.id)) {
    return res.status(400).send({ message: "Invalid student id." });
  }
  if (req.id !== req.params.id) {
    return res.status(403).send({ message: "Unauthorized!" });
  }

  try {
    const student = await studentRepository.updateStudent(req.id, {
      country: req.body.country,
      city: req.body.city,
      address: req.body.address,
      phone: req.body.phone,
      workAt: req.body.workAt,
      class: req.body.class,
      promotion: req.body.promotion,
      linkedin: req.body.linkedin,
      aboutme: req.body.aboutme,
    });
    if (req.body.city || req.body.country) {
      location.locateInBackground(studentRepository, req.id, { city: student?.city, country: student?.country });
    }
    return res.status(200).send({ message: "User updated" });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.companiesInfo = async (req, res) => {
  const info = [];
  if (!req.body.companies || req.body.companies.length === 0) {
    return res.status(200).send(info);
  }

  try {
    const companyIds = req.body.companies.filter((id) => isUuid(id));
    const companies = await companyRepository.findByIds(companyIds);
    companies.forEach((company) => {
      info.push({
        id: company.id,
        name: company.name,
        about: company.about,
        address: company.address,
        city: company.city,
        country: company.country,
        email: company.email,
        phone: company.phone,
        website: company.website,
        logo: company.logo,
      });
    });
    res.status(200).send(info);
  } catch (err) {
    console.error("Error finding company:", err);
    res.status(200).send(info);
  }
};

exports.deleteStudent = async (req, res) => {
  if (req.id !== req.params.id) {
    return res.status(404).send({ message: "Unauthorized!" });
  }
  try {
    const deleted = await removeAccount("student", req.id);
    if (!deleted) {
      return res.status(404).send({ message: "User Not found." });
    }
    return res.status(200).send({ message: "User deleted" });
  } catch (err) {
    return serverError(res, err);
  }
};
