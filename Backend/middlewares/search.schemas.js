const Joi = require("joi");

/** Saved searches. Alerts run these filters against every new offer, so nothing else is stored. */
const buildSearchSchemas = ({ customMessages, daySchema, offerTypeSchema, uuidSchema }) => {
  const fields = {
    name: Joi.string().trim().min(1).max(80),
    filters: Joi.object({
      q: Joi.string().trim().max(200).allow(""),
      type: Joi.alternatives(offerTypeSchema, Joi.array().items(offerTypeSchema).max(10)),
      companyId: uuidSchema.allow(""),
      dateFrom: daySchema.allow(""),
      dateTo: daySchema.allow(""),
      active: Joi.boolean(),
      sort: Joi.string().valid("date", "title", "type"),
      limit: Joi.number(),
      offset: Joi.number(),
    }),
    notify: Joi.boolean(),
  };
  return {
    savedSearch: Joi.object({ ...fields, name: fields.name.required() }).messages(customMessages),
    savedSearchUpdate: Joi.object(fields).min(1).messages(customMessages),
  };
};

module.exports = { buildSearchSchemas };
