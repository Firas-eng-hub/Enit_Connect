const { adminRepository, notificationRepository } = require("../repositories");
const { appUrl, email, notify } = require("./notices");

/**
 * Companies that register themselves confirm their email first and then wait here (status
 * "Review") until an admin approves them. Students see only approved companies.
 */

/** Tell the admins that a company is waiting. Never fails the request. */
const askForReview = async (company) => {
  try {
    const admins = await adminRepository.listIds();
    await notificationRepository.createMany(
      admins.map((recipientId) => ({
        recipientType: "admin",
        recipientId,
        title: "A company is waiting for approval",
        message: `${company.name} confirmed its email address.`,
        type: "warning",
        extra: { key: "companyReview", params: { name: company.name }, link: "/admin/search?show=waiting" },
      }))
    );
  } catch (err) {
    console.warn("Company review notification failed:", err.message || err);
  }
};

/** Tell the company that it can sign in. */
const tellApproved = async (company) => {
  await notify({
    recipientType: "company",
    recipientId: company.id,
    key: "companyApproved",
    title: "Your company account is open",
    message: "You can publish offers now.",
    type: "success",
    link: "/company/home",
  });
  email({
    recipient: company,
    subject: "Your ENIT Connect company account is open",
    heading: "Your account was approved",
    paragraphs: [`Hello ${company.name},`, "ENIT approved your company account. You can sign in and publish offers."],
    action: { label: "Sign in", url: appUrl("/login") },
    footer: "You get this email because this address was used to register a company on ENIT Connect.",
  });
};

module.exports = { askForReview, tellApproved };
