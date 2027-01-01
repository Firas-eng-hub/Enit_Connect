const { notificationRepository, savedSearchRepository } = require("../repositories");
const { broadcastInBackground } = require("./broadcast-notify");
const { offerTopic } = require("../utils/notification-preferences");
const { runInBackground } = require("../utils/background");

const LINK = "/user/offers";
const offerLink = (offerId) => `${LINK}?offer=${offerId}`;

/** Students whose saved search finds the offer get their own notification. Returns their ids. */
const alertSavedSearches = async (offer, company) => {
  try {
    const people = await savedSearchRepository.listAlerted({
      title: offer.title,
      content: offer.content,
      type: offer.type,
      companyId: offer.company_id,
    });
    await notificationRepository.createMany(
      people.map((person) => ({
        recipientType: "student",
        recipientId: person.user_id,
        title: `New offer for "${person.name}"`,
        message: `${company} published "${offer.title}".`,
        extra: {
          key: "searchMatch",
          params: { company, offer: offer.title, search: person.name },
          link: offerLink(offer.id),
        },
      }))
    );
    return people.map((person) => person.user_id);
  } catch (err) {
    console.warn("Saved search alerts failed:", err.message || err);
    return [];
  }
};

/** A new offer: alerts first, then the announcement for everyone else who follows its type. */
const published = (offer, company) =>
  runInBackground(
    alertSavedSearches(offer, company).then((except) =>
      broadcastInBackground(
        ["student"],
        {
          topic: offerTopic(offer.type),
          title: "New offer",
          message: `${company} published "${offer.title}".`,
          extra: { key: "newOffer", params: { company, offer: offer.title } },
          links: { student: offerLink(offer.id) },
          except,
        },
        "Offer created"
      )
    )
  );

module.exports = { offerLink, published };
