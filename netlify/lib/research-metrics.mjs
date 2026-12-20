// Each daily aggregate counts accounts once per event. Never log addresses, symbols or user IDs.
// The account stores only the last calendar day for each action. A later day counts as a return.
export async function metric(store, user, update, event) {
  if (!["registered","verified","research","follow"].includes(event)) return;
  const day = new Date().toISOString().slice(0, 10);
  let prior;
  try {
    const changed = await update(store, user, account => {
      prior = account.activity_days?.[event];
      if (prior === day) return {error:"already counted", status:409};
      return {...account, activity_days:{...account.activity_days,[event]:day}};
    });
    if (changed?.error || prior === day) return;
    for (const name of [event, ...(prior ? [event + "_return"] : [])]) {
      const key = "metrics/" + day + "/" + name;
      for (let i=0; i<5; i++) {
        const last = await store.getWithMetadata(key, {type:"json"});
        const saved = await store.setJSON(key, {count:(last?.data?.count || 0)+1}, last ? {onlyIfMatch:last.etag} : {onlyIfNew:true});
        if (saved.modified !== false) break;
      }
    }
  } catch { console.warn("Activity counter unavailable"); }
}
