// Documents no longer keep versions. Rows from before that are only cleaned up with their document.

/** Forget the old versions of a document and return the links of their files. */
const takeLinks = async (client, documentId) => {
  const result = await client.query(
    "DELETE FROM document_versions WHERE document_id = $1 RETURNING link",
    [documentId]
  );
  return result.rows.map((row) => row.link);
};

module.exports = { takeLinks };
