const settings = {
    title: 'Settings', subtitle: 'Manage your account preferences',
    companySubtitle: 'Manage your company account preferences',
    password: {
        title: "Password",
        intro: "Your other devices are signed out when you change it.",
        current: "Current password",
        new: "New password",
        save: "Change password",
        changed: "Password changed. Your other devices are signed out.",
        currentMissing: "Enter your current password.",
        wrong: "This isn't your current password.",
        same: "Choose a password you don't use yet.",
        failed: "Your password wasn't changed. Try again.",
    },
    notifications: {
        title: 'Notification preferences',
        email: 'Email notifications', emailDesc: 'Receive updates via email',
        emailDescCompany: 'Receive new applications via email',
    },
    language: {
        title: 'Language', language: 'Language',
        applied: 'Language changed to {{lang}}',
    },
};

export default settings;
