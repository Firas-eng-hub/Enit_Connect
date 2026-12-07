const nodemailer = require('nodemailer');
const path = require('path');
const Email = require('email-templates');

// Gmail SMTP Configuration
const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,  // Your Gmail address
        pass: process.env.EMAIL_PASS   // Your Gmail App Password (NOT regular password)
    }
});

const emailsender = new Email({
    transport: transport,
    send: true,
    preview: false,
    views: {
        root: path.join(__dirname, '..', 'emails'),
    },
});

exports.sendConfirmationEmail = (name, email, confirmationCode) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping confirmation email for:', email);
        return;
    }

    emailsender.send({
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
    });
};

// Returns a promise that never rejects: callers fire it after responding, so a
// failure is logged here rather than surfacing as an unhandled rejection.
exports.sendPasswordResetEmail = ({ name, email, resetUrl, ttlMinutes }) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping password reset email.');
        return Promise.resolve({ skipped: true });
    }

    return emailsender.send({
        template: 'password-reset',
        message: {
            from: `TIC-ENIT <${process.env.EMAIL_USER}>`,
            to: email,
        },
        locals: {
            name,
            resetUrl,
            ttlMinutes,
        }
    }).then(() => ({ success: true })).catch((err) => {
        console.error("Failed to send password reset email:", err.message);
        return { success: false };
    });
};

exports.sendSearchEmail = (maillist, object, message) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log('Email credentials not configured. Skipping search email.');
        return;
    }

    maillist.forEach(function (to) {
        emailsender.send({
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
        });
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
