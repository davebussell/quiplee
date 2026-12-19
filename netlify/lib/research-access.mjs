// Free browser access to live research. This is not a paid membership or API entitlement.
export async function researchAccess(req, accountStore, readSession) {
  const sess = await readSession(req, accountStore);
  const status = !sess ? 401 : (sess.acct?.email && sess.acct?.email_ok === true) ? 204 : 403;
  return new Response(null, { status, headers: {
    "cache-control":"private, no-store", vary:"cookie", "x-robots-tag":"noindex"
  }});
}
