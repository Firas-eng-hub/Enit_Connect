const { serverError } = require("../utils/http");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const { generateVerificationCode, getVerificationExpiry, getVerificationLimits } = require("../utils/verification");
const nodemailer = require("../config/nodemailer.config");
const location = require("../config/geocoder.config");
const config = require("../config/auth.config");
const { accountTypeForPromotion } = require("../utils/account-type");
const { canEditPrograms } = require("../middlewares/programEditor");
const applicationNotices = require("../helpers/application-notices");
const {
  studentRepository,
  applicationRepository,
  offerRepository,
  postRepository,
  notificationRepository,
  adminRepository,
  companyRepository,
  refreshTokenRepository,
} = require("../repositories");
const { isUuid, pickAllowed } = require("../utils/validation");
const { tunisDay } = require("../utils/days");
const { parseLimit, parseOffset } = require("../utils/pagination");

// A well-formed bcrypt hash of a discarded random value. Compared against when
// no account matches, so an unknown email costs the same time as a known one
// and cannot be distinguished by response latency.
const DUMMY_PASSWORD_HASH =
  "$2b$10$T5kVuZGqo8hrqAziZa3pcOwGlBpsxO4M63pWnEeiDkEggG2vtF.xi";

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

exports.updatePicture = async (req, res) => {
  let imagePath = `${process.env.BASE_URL}/uploads/`;
  if (req.file && req.file.filename) {
    imagePath += req.file.filename;
  }

  if (req.id !== req.params.id) {
    return res.status(404).send({ message: "Unauthorized!" });
  }

  try {
    await studentRepository.updatePicture(req.params.id, imagePath);
    res.status(200).send({ message: "User updated" });
  } catch (err) {
    console.error(err);
    serverError(res, err);
  }
};

exports.signup = async (req, res) => {
  try {
    const hash = await bcrypt.hash(req.body.password, 10);
    const email = (req.body.email || "").trim().toLowerCase();
    let confirmCode = generateVerificationCode();
    const verificationExpiresAt = getVerificationExpiry();
    while (await studentRepository.findByConfirmationCode(confirmCode)) {
      confirmCode = generateVerificationCode();
    }

    const getLocation = () =>
      new Promise((resolve) => {
        location.latlng(req, res, (result) => {
          resolve(result);
        });
      });

    const locationResult = await getLocation();
    const latitude = locationResult ? locationResult.latitude : null;
    const longitude = locationResult ? locationResult.longitude : null;

    const student = await studentRepository.createStudent({
      firstname: req.body.firstname,
      lastname: req.body.lastname,
      email,
      password: hash,
      confirmationCode: confirmCode,
      verificationExpiresAt,
      verificationAttempts: 0,
      country: req.body.country,
      city: req.body.city,
      address: req.body.address,
      phone: req.body.phone,
      type: accountTypeForPromotion(req.body.promotion),
      workAt: req.body.workAt,
      class: req.body.class,
      promotion: req.body.promotion,
      linkedin: req.body.linkedin,
      picture: req.body.picture,
      aboutme: req.body.aboutme,
      latitude,
      longitude,
      status: "Pending",
      confirmationCode: confirmCode,
    });

    try {
      const admins = await adminRepository.listIds();
      if (admins.length > 0) {
        await notificationRepository.createMany(
          admins.map((adminId) => ({
            recipientType: "admin",
            recipientId: adminId,
            title: "New student account",
            message: `${student.firstname} ${student.lastname} created a student account.`,
            extra: { key: "studentSignup", params: { name: `${student.firstname} ${student.lastname}` }, link: "/admin/search" },
          }))
        );
      }
    } catch (notifyError) {
      console.warn("Student signup notifications failed:", notifyError.message || notifyError);
    }

    res.status(201).send({ message: "User was registered successfully! Please check your email." });

    nodemailer.sendConfirmationEmail(
      student.firstname,
      student.email,
      student.confirmation_code
    );
  } catch (err) {
    console.error("Student signup failed:", err);
    return res.status(500).send({ message: "Registration failed. Please try again later." });
  }
};

exports.signin = async (req, res) => {
  const authJwt = require("../middlewares/authJwt");

  try {
    const email = (req.body.email || "").trim().toLowerCase();
    const student = await studentRepository.findByEmail(email);

    // Always run a bcrypt comparison, even when no account exists, so the
    // response time does not reveal whether the email is registered.
    let passwordIsValid = false;
    try {
      passwordIsValid = await bcrypt.compare(
        req.body.password || "",
        student ? student.password : DUMMY_PASSWORD_HASH
      );
    } catch (compareError) {
      passwordIsValid = false;
    }

    if (!student || !passwordIsValid) {
      return res.status(401).send({ message: "Invalid email or password." });
    }

    // Account status is only disclosed AFTER the password is proven. Checking
    // it first turned this endpoint into an account-existence oracle.
    if (student.status !== "Active") {
      return res.status(401).send({
        message: "Pending Account. Please Verify Your Email!",
      });
    }

    const token = jwt.sign({ email: student.email, id: student.id }, config.secret, {
      expiresIn: "24h",
    });

    const refreshToken = await refreshTokenRepository.createToken(student.id, "Student");
    authJwt.setAuthCookies(res, token, refreshToken, "student");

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

exports.verifyUser = async (req, res) => {
  try {
    const code = req.body.code;
    const email = (req.body.email || "").trim().toLowerCase();
    if (!code) {
      return res.status(400).send({ message: "Verification code is required." });
    }

    const { maxAttempts } = getVerificationLimits();
    const isExpired = (expiresAt) =>
      expiresAt && new Date(expiresAt).getTime() < Date.now();

    let student = null;
    if (email) {
      student = await studentRepository.findByEmail(email);
      if (!student) {
        return res.status(400).send({ message: "Invalid verification code." });
      }
      if (student.status === "Active") {
        return res.status(400).send({ message: "Account already verified." });
      }
      if ((student.verification_attempts || 0) >= maxAttempts) {
        return res.status(429).send({ message: "Too many attempts. Please request a new code." });
      }
      if (isExpired(student.verification_expires_at)) {
        return res.status(400).send({ message: "Verification code expired. Please request a new one." });
      }
      if (student.confirmation_code !== code) {
        await studentRepository.incrementVerificationAttempts(student.id);
        return res.status(400).send({ message: "Invalid verification code." });
      }
    } else {
      student = await studentRepository.findByConfirmationCode(code);
      if (!student) {
        return res.status(404).send({ message: "User Not found." });
      }
      if (student.status === "Active") {
        return res.status(400).send({ message: "Account already verified." });
      }
      if ((student.verification_attempts || 0) >= maxAttempts) {
        return res.status(429).send({ message: "Too many attempts. Please request a new code." });
      }
      if (isExpired(student.verification_expires_at)) {
        return res.status(400).send({ message: "Verification code expired. Please request a new one." });
      }
    }

    await studentRepository.verifyStudent(student.id);
    res.status(200).send({ message: "Account Verified!" });
  } catch (err) {
    serverError(res, err);
  }
};

exports.resendVerificationCode = async (req, res) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();
    if (!email) {
      return res.status(400).send({ message: "Email is required." });
    }

    let confirmCode = generateVerificationCode();
    while (await studentRepository.findByConfirmationCode(confirmCode)) {
      confirmCode = generateVerificationCode();
    }

    const verificationExpiresAt = getVerificationExpiry();
    const student = await studentRepository.updateConfirmationCodeByEmail(
      email,
      confirmCode,
      verificationExpiresAt
    );
    if (student) {
      nodemailer.sendConfirmationEmail(
        student.firstname,
        student.email,
        student.confirmation_code
      );
    }

    return res.status(200).send({
      message: "If that email exists, a new verification code has been sent.",
    });
  } catch (err) {
    console.error("Resend student verification failed:", err);
    return res.status(500).send({ message: "Unable to resend verification code." });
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
    const getLocation = () =>
      new Promise((resolve) => {
        location.latlng(req, res, (result) => {
          resolve(result);
        });
      });

    let locationResult = null;
    try {
      locationResult = await getLocation();
    } catch (err) {
      console.error("Location lookup failed:", err);
    }

    const updateData = {
      status: "Active",
      country: req.body.country,
      city: req.body.city,
      address: req.body.address,
      phone: req.body.phone,
      type: req.body.type,
      workAt: req.body.workAt,
      class: req.body.class,
      promotion: req.body.promotion,
      linkedin: req.body.linkedin,
      picture: req.body.picture,
      aboutme: req.body.aboutme,
    };

    if (locationResult) {
      updateData.latitude = locationResult.latitude;
      updateData.longitude = locationResult.longitude;
    }

    await studentRepository.updateStudent(req.params.id, updateData);
    return res.status(200).send({ message: "User updated" });
  } catch (err) {
    console.error("Failed to update student:", err);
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
    const deleted = await studentRepository.deleteStudent(req.params.id);
    if (!deleted) {
      return res.status(404).send({ message: "User Not found." });
    }
    res.status(200).send({ message: "User deleted" });
  } catch (err) {
    console.error(err);
    serverError(res, err);
  }
};
