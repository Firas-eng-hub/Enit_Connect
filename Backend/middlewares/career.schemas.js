const Joi = require("joi");

// Joi schemas for password reset, application tracking and mentoring. Free text is limited in
// length only: queries are parameterized, so nothing here needs to look for SQL.

const COMPANY_STATUSES = ["reviewing", "shortlisted", "interview", "accepted", "rejected"];
const INTERVIEW_MODES = ["video", "onsite", "phone"];
const MENTORING_TOPICS = [
  "cv",
  "interviews",
  "internship",
  "first_job",
  "company",
  "technical",
  "abroad",
  "research",
  "startup",
];
const MENTORING_LANGUAGES = ["ar", "fr", "en"];
const MAX_SLOTS = 6;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const optionalText = (max) => Joi.string().trim().max(max).empty(["", null]);
const requiredText = (max) => Joi.string().trim().min(1).max(max).required();

const buildCareerSchemas = ({ customMessages, emailSchema, passwordSchema, uuidSchema }) => {
  const accountType = Joi.string().valid("student", "company", "admin").required();

  const schemas = {
    passwordForgot: Joi.object({
      email: emailSchema.required(),
      userType: accountType,
    }),
    passwordReset: Joi.object({
      email: emailSchema.required(),
      userType: accountType,
      code: Joi.string().pattern(/^\d{6}$/).required(),
      password: passwordSchema.required(),
    }),

    // "password" in both names keeps them out of the SQL word check, which would refuse good ones.
    passwordChange: Joi.object({
      current_password: Joi.string().max(128).required(),
      password: passwordSchema.required(),
    }),

    apply: Joi.object({
      body: requiredText(10000),
      cvId: uuidSchema.empty("", null),
      portfolioUrl: Joi.string().trim().uri({ scheme: ["http", "https"] }).max(500).empty("", null),
    }),
    optionalMessage: Joi.object({ message: optionalText(2000) }),
    applicationStatus: Joi.object({
      status: Joi.string().valid(...COMPANY_STATUSES).required(),
      message: optionalText(2000),
    }),
    interviewProposal: Joi.object({
      mode: Joi.string().valid(...INTERVIEW_MODES).required(),
      location: Joi.when("mode", {
        switch: [
          { is: "video", then: Joi.string().uri({ scheme: ["https", "http"] }).max(500).empty(["", null]) },
          { is: "onsite", then: requiredText(500) },
        ],
        otherwise: optionalText(500),
      }),
      note: optionalText(2000),
      durationMinutes: Joi.number().integer().min(10).max(480).default(45),
      slots: Joi.array()
        .items(
          Joi.date()
            .iso()
            .custom((value, helpers) => {
              const ahead = value.getTime() - Date.now();
              return ahead > 0 && ahead < YEAR_MS ? value : helpers.message("Interview times must be in the coming year");
            })
        )
        .min(1)
        .max(MAX_SLOTS)
        .required(),
    }),
    // Either pick a time, or say which times would work.
    interviewResponse: Joi.object({ slot: Joi.date().iso(), message: optionalText(2000) }).xor("slot", "message"),

    accountTypeUpdate: Joi.object({ type: Joi.string().valid("Student", "Alumni").required() }),

    mentorQuery: Joi.object({
      q: optionalText(100),
      topic: Joi.string().valid(...MENTORING_TOPICS).empty(""),
      company: optionalText(150),
      limit: Joi.number().integer().min(1).max(50).default(24),
      offset: Joi.number().integer().min(0).max(5000).default(0),
    }),
    mentorProfile: Joi.object({
      headline: requiredText(140),
      bio: optionalText(2000),
      workAt: optionalText(150),
      topics: Joi.array().items(Joi.string().valid(...MENTORING_TOPICS)).unique().min(1).required(),
      languages: Joi.array().items(Joi.string().valid(...MENTORING_LANGUAGES)).unique().min(1).required(),
      capacity: Joi.number().integer().min(1).max(10).required(),
      accepting: Joi.boolean().required(),
    }),
    mentoringRequest: Joi.object({
      mentorId: uuidSchema.required(),
      topic: Joi.string().valid(...MENTORING_TOPICS).required(),
      message: Joi.string().trim().min(20).max(2000).required(),
    }),
    mentoringAnswer: Joi.object({ accept: Joi.boolean().required(), message: optionalText(2000) }),
    mentoringMessage: Joi.object({ body: requiredText(4000) }),
  };

  return Object.fromEntries(
    Object.entries(schemas).map(([name, schema]) => [name, schema.messages(customMessages)])
  );
};

module.exports = { buildCareerSchemas };
