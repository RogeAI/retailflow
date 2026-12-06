// Public synthetic policy validation. No provider calls or persistent readiness state.
// Call only with the trusted manifest generated from Customer_Policy_v1.0.md.
function fail(message) { throw new Error('POLICY_UNAVAILABLE: ' + message); }
function identity(doc) { return doc.metadata.policyId + ':' + doc.metadata.language; }
function validateDocument(doc, manifest) {
  if (!doc || typeof doc !== 'object' || typeof doc.pageContent !== 'string' || !doc.metadata || typeof doc.metadata !== 'object' || Array.isArray(doc.metadata)) fail('Malformed document');
  const m = doc.metadata;
  const expected = manifest.find(x => x.metadata.policyId === m.policyId && x.metadata.language === m.language);
  if (!expected || doc.pageContent !== expected.pageContent) fail('Unknown or altered passage');
  for (const k of ['policyId','version','language','section','source']) if (m[k] !== expected.metadata[k]) fail('Metadata mismatch');
  for (const k of Object.keys(m)) if (!['policyId','version','language','section','source','loc','blobType'].includes(k)) fail('Unexpected metadata');
  if (m.blobType !== undefined && m.blobType !== 'text/plain') fail('Unexpected loader type');
  if (m.loc !== undefined && (JSON.stringify(m.loc) !== JSON.stringify({lines:{from:1,to:1}}))) fail('Unexpected text split');
  return expected;
}
function validateSet(docs, manifest) {
  if (!Array.isArray(docs) || docs.length !== 10 || manifest.length !== 10) fail('Incomplete or extra batch');
  const seen = new Set();
  for (const doc of docs) { const expected = validateDocument(doc, manifest); const key = identity(expected); if (seen.has(key)) fail('Duplicate passage'); seen.add(key); }
  return true;
}
function validateQuery(question, language) {
  if (!['en','he'].includes(language) || typeof question !== 'string' || !question.trim() || question.length > 2000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(question)) fail('Invalid query');
  return question.trim();
}
function selectPolicyEvidence(results, manifest, question, language, requiredPolicyIds) {
  validateQuery(question, language);
  // Topic IDs must be assigned by a trusted relevance decision, never taken from public input.
  if (!Array.isArray(requiredPolicyIds) || !requiredPolicyIds.length || requiredPolicyIds.length > 3 || new Set(requiredPolicyIds).size !== requiredPolicyIds.length || requiredPolicyIds.some(id => !manifest.some(d => d.metadata.policyId === id))) fail('Relevance not established');
  if (!Array.isArray(results) || !results.length || results.length > 3) fail('No bounded retrieval');
  const seen = new Set(), selected = [];
  for (const item of results) {
    if (!item || !Number.isFinite(item.score)) fail('Malformed retrieval');
    const expected = validateDocument(item.document, manifest), key = identity(expected);
    if (seen.has(key)) fail('Duplicate retrieval'); seen.add(key);
    if (expected.metadata.language === language && requiredPolicyIds.includes(expected.metadata.policyId)) selected.push(expected);
  }
  if (requiredPolicyIds.some(id => !selected.some(d => d.metadata.policyId === id))) fail('Insufficient language-specific evidence');
  return selected;
}
if (typeof module !== 'undefined') module.exports = {validateDocument,validateSet,validateQuery,selectPolicyEvidence};
