const { serverError } = require("../utils/http");
const offerNotices = require("../helpers/offer-notices");
const { notify } = require("../helpers/notices");
const {
  offerRepository,
  companyRepository,
  offerViewRepository,
} = require("../repositories");
const { isUuid, parseJson, pickAllowed } = require("../utils/validation");

const allowedSearchFields = {
  title: "title",
  type: "type",
  content: "content",
  start: "start_date",
  end: "end_date",
};

// Candidacies carry applicant PII. Only the owning company sees all of them;
// a student only sees their own; everyone else sees none.
const visibleCandidacies = (offer, candidacies, requesterId) => {
  if (requesterId && String(offer.company_id) === String(requesterId)) return candidacies;
  if (!requesterId) return [];
  return candidacies.filter((c) => String(c.studentId) === String(requesterId));
};

const buildOffersWithCandidacies = async (offers, requesterId) => {
  if (!offers.length) return [];
  const offerIds = offers.map((offer) => offer.id);
  const candidacyRows = await offerRepository.listCandidaciesByOfferIds(offerIds, requesterId);
  const candidacyMap = new Map();
  candidacyRows.forEach((row) => {
    const list = candidacyMap.get(row.offer_id) || [];
    list.push(offerRepository.mapCandidacyRow(row));
    candidacyMap.set(row.offer_id, list);
  });

  return offers.map((offer) =>
    offerRepository.mapOfferRow(
      offer,
      visibleCandidacies(offer, candidacyMap.get(offer.id) || [], requesterId)
    )
  );
};

exports.addOffer = async (req, res) => {
  try {
    if (!isUuid(req.id)) {
      return res.status(401).send({ message: "Unauthorized!" });
    }

    const start = req.body.start || req.body.start_date;
    const end = req.body.end || req.body.end_date;

    const offer = await offerRepository.createOffer({
      title: req.body.title,
      type: req.body.type,
      start,
      end,
      applyBy: req.body.apply_by,
      content: req.body.content,
      companyId: req.id,
      createdAt: req.body.createdat || new Date(),
      docs: req.body.docs || [],
    });

    try {
      let companyName = "A company";
      const company = await companyRepository.findById(req.id);
      if (company?.name) {
        companyName = company.name;
      }
      // Off the request path.
      offerNotices.published(offer, companyName);
    } catch (notifyError) {
      console.warn("Offer created but notifications failed:", notifyError.message || notifyError);
    }

    res.status(201).send({ message: "Offer added successfully!" });
  } catch (error) {
    serverError(res, error);
  }
};

exports.getAll = async (req, res) => {
  try {
    const offers = await offerRepository.listOffers();
    const response = await buildOffersWithCandidacies(offers, req.id);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getByKey = async (req, res) => {
  try {
    const { property, key } = req.query;
    const column = pickAllowed(allowedSearchFields, property);
    if (!column || !key) {
      return res.status(400).send({ message: "Invalid search parameters." });
    }
    const offers = await offerRepository.searchByKey(column, key);
    const response = await buildOffersWithCandidacies(offers, req.id);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getCompanyOffers = async (req, res) => {
  try {
    // /myoffers -> the authenticated company; /company/:id/offers -> public listing
    const companyId = req.params.id || req.id;
    if (!companyId || !isUuid(companyId)) {
      return res.status(400).send({ message: "Invalid company id." });
    }
    const offers = await offerRepository.listOffersByCompany(companyId);
    const response = await buildOffersWithCandidacies(offers, req.id);
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getCandidacies = async (req, res) => {
  try {
    const offerId = req.query.id;
    if (!offerId || !isUuid(offerId)) {
      return res.status(400).send({ message: "Invalid offer id." });
    }

    const offer = await offerRepository.findById(offerId);
    if (!offer) {
      return res.status(404).send({ message: "No Candidacies found." });
    }
    if (String(offer.company_id) !== String(req.id)) {
      return res.status(403).send({ message: "Unauthorized offer access." });
    }

    const candidacies = await offerRepository.listCandidacies(offerId);
    const response = offerRepository.mapOfferRow(
      offer,
      candidacies.map(offerRepository.mapCandidacyRow)
    );
    res.status(200).send(response);
  } catch (err) {
    serverError(res, err);
  }
};

exports.getOfferById = async (req, res) => {
  try {
    if (!isUuid(req.params.id)) {
      return res.status(400).send({ message: "Invalid offer id." });
    }
    const offer = await offerRepository.findById(req.params.id);
    if (!offer) {
      return res.status(404).send({ message: "Offer not found." });
    }

    // Record view (best-effort, don't fail the request)
    try {
      await offerViewRepository.recordView(offer.id, req.id || null, req.cookies?.userType || "anonymous");
    } catch { /* ignore */ }

    const candidacies = await offerRepository.listCandidacies(offer.id);
    const response = offerRepository.mapOfferRow(
      offer,
      visibleCandidacies(offer, candidacies.map(offerRepository.mapCandidacyRow), req.id)
    );
    return res.status(200).send(response);
  } catch (err) {
    console.error("Get offer failed:", err);
    return res.status(500).send({ message: "Internal server error." });
  }
};

exports.updateOffer = async (req, res) => {
  const offerId = req.query.id || req.params.id;
  if (!offerId || !isUuid(offerId)) {
    return res.status(400).send({ message: "Invalid offer id." });
  }

  try {
    const existing = await offerRepository.findById(offerId);
    if (!existing) {
      return res.status(404).send({ message: "Offer not found." });
    }
    if (String(existing.company_id) !== String(req.id)) {
      return res.status(403).send({ message: "Unauthorized offer access." });
    }
    // Only what was sent changes. An empty end date or last day to apply removes it.
    const { title, type, content, start, start_date: startDate, end, end_date: endDate, apply_by: applyBy } = req.body;
    const sent = (value, current) => (value === undefined ? current : value);
    const next = {
      title: title || existing.title,
      type: type || existing.type,
      start: start || startDate || existing.start_date,
      end: sent(end, sent(endDate, existing.end_date)),
      applyBy: sent(applyBy, existing.apply_by),
      content: content || existing.content,
      docs: parseJson(existing.docs, []),
    };
    if (next.end && next.start && new Date(next.end) <= new Date(next.start)) {
      return res.status(400).send({ message: "End date must be greater than start date" });
    }
    const updated = await offerRepository.updateOffer(offerId, next);
    if (!updated) {
      return res.status(404).send({ message: "Offer not found." });
    }
    return res.status(200).send({ message: "Offer updated" });
  } catch (err) {
    console.error(err);
    return serverError(res, err);
  }
};

exports.deleteOffre = async (req, res) => {
  const offerId = req.query.id || req.params.id;
  if (!offerId || !isUuid(offerId)) {
    return res.status(400).send({ message: "Invalid offer id." });
  }
  try {
    const existing = await offerRepository.findById(offerId);
    if (!existing) {
      return res.status(404).send({ message: "Offer not found." });
    }
    if (String(existing.company_id) !== String(req.id)) {
      return res.status(403).send({ message: "Unauthorized offer access." });
    }
    const candidacies = await offerRepository.listCandidacies(offerId);
    const deleted = await offerRepository.deleteOffer(offerId);
    if (!deleted) {
      return res.status(404).send({ message: "Offer not found." });
    }
    // Deleting the offer deletes its applications, so people still in the running must be told.
    const company = await companyRepository.findById(req.id);
    for (const { student_id: studentId, status } of candidacies) {
      if (!studentId || ["rejected", "withdrawn"].includes(status)) continue;
      // eslint-disable-next-line no-await-in-loop
      await notify({
        recipientType: "student",
        recipientId: studentId,
        key: "offerRemoved",
        params: { offer: existing.title, company: company?.name || "The company" },
        title: "Offer removed",
        message: `${company?.name || "The company"} removed the offer "${existing.title}", so your application is closed.`,
        type: "warning",
        link: "/user/offers",
      });
    }
    return res.status(200).send({ message: "Offer deleted" });
  } catch (error) {
    console.error(error);
    return serverError(res, error);
  }
};
