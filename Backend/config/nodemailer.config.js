const nodemailer = require('nodemailer');
const path = require('path');
const pug = require('pug');
const { runInBackground } = require('../utils/background');

// Gmail SMTP Configuration
const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,  // Your Gmail address
        pass: process.env.EMAIL_PASS   // Your Gmail App Password (NOT regular password)
    }
});

const EMAILS_DIR = path.join(__dirname, '..', 'emails');

// Each template folder holds subject.pug, html.pug (styles already inline) and text.pug.
const renderTemplate = (template, locals) => {
    const render = (part) => pug.renderFile(path.join(EMAILS_DIR, template, `${part}.pug`), { ...locals, cache: true });
    return { subject: render('subject').trim(), html: render('html'), text: render('text') };
};

const emailsender = {
    // async, so a template error rejects like a transport error does
    send: async ({ template, message, locals }) =>
        transport.sendMail({ ...message, ...renderTemplate(template, locals) }),
};

exports.sendConfirmationEmail = (name, email, confirmationCode) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping confirmation email for:', email);
        return;
    }

    runInBackground(emailsender.send({
        template: 'confirmation',
        message: {
            from: `TIC-ENIT <${process.env.EMAIL_USER}>`,
            to: email,
        },
        locals: {
            name: name,
            confirmationCode: confirmationCode,
        }
    }).then(() => {
        console.log("Confirmation email sent to:", email);
    }).catch((err) => {
        console.error("Failed to send confirmation email:", err.message);
    }));
};

/**
 * Transactional notice in the shared layout (emails/notice): password resets, application
 * updates, mentoring. Every value is escaped by Pug. Sending happens in the background; the
 * returned promise is only for callers that send many and want to go a few at a time.
 */
exports.sendNotice = ({ to, subject, heading, paragraphs = [], code, quote, details = [], action, footer, attachments }) => {
    if (!to) return;
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping notice email:', subject);
        return;
    }

    return runInBackground(emailsender.send({
        template: 'notice',
        message: {
            from: `ENIT Connect <${process.env.EMAIL_USER}>`,
            to,
            attachments,
        },
        locals: {
            subject,
            heading: heading || subject,
            paragraphs,
            code: code || null,
            quote: quote || null,
            details,
            action: action || null,
            footer: footer || null,
        }
    }).catch((err) => {
        console.error("Failed to send notice email:", err.message);
    }));
};

exports.sendSearchEmail = (maillist, object, message) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping search email.');
        return;
    }

    maillist.forEach(function (to) {
        runInBackground(emailsender.send({
            template: 'search',
            message: {
                from: `TIC-ENIT <${process.env.EMAIL_USER}>`,
                to: to,
            },
            locals: {
                object: object,
                message: message,
            }
        }).catch((err) => {
            console.error("Failed to send search email to", to, ":", err.message);
        }));
    });
};

exports.sendRawEmail = async ({ to, subject, text, html }) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping raw email to:', to);
        return { skipped: true };
    }

    try {
        await transport.sendMail({
            from: `TIC-ENIT <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
            html,
        });
        return { success: true };
    } catch (err) {
        console.error("Failed to send raw email:", err.message);
        return { success: false, error: err.message };
    }
};
