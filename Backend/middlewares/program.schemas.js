const Joi = require("joi");
const { UPLOAD_PATH } = require("../utils/rich-content");

// Joi schemas for the programs section.

const MAX_CONTENT_LENGTH = 2 * 1000 * 1000;
const title = Joi.string().trim().min(1).max(160);

const buildProgramSchemas = ({ uuidSchema }) => {
  const program = {
    name: Joi.string().trim().min(1).max(120),
    summary: Joi.string().trim().max(400).allow("", null),
    color: Joi.string().pattern(/^#[0-9a-f]{6}$/i),
    cover: Joi.string().pattern(UPLOAD_PATH).allow(null),
  };
  return {
    programCreate: Joi.object({ ...program, name: program.name.required() }),
    programUpdate: Joi.object(program).min(1),
    programOrder: Joi.object({ ids: Joi.array().items(uuidSchema).min(1).max(500).required() }),
    programPageCreate: Joi.object({ title: title.required() }),
    // content is a JSON *string*: the global trimmer in app.js strips the spaces around every
    // string of a JSON body, which would glue bold words to their neighbours.
    programPageSave: Joi.object({
      title: title.required(),
      content: Joi.string().max(MAX_CONTENT_LENGTH).required(),
      publish: Joi.boolean().default(false),
    }),
  };
};

module.exports = { buildProgramSchemas };
