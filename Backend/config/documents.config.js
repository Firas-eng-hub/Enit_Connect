// Limits of "My documents". The app gets them from GET /api/student/documents.
const MB = 1024 * 1024;

module.exports = {
  STUDENT_MAX_FILE_BYTES: 5 * MB,
  STUDENT_MAX_TOTAL_BYTES: 20 * MB,
  STUDENT_MAX_FILES: 10,
  // Formats a CV can have when it is sent with an application.
  CV_EXTENSIONS: ["pdf", "doc", "docx"],
};
