/**
 * In-process SSE hub. Channels keyed by business id (or "*" for broadcast).
 * Dev only — production realtime moves to Supabase channels in Phase T.
 */
const channels = new Map();

function getChannel(id) {
  let set = channels.get(id);
  if (!set) {
    set = new Set();
    channels.set(id, set);
  }
  return set;
}

export function subscribe(req, res, businessId) {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  const send = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  send("ready", { business_id: businessId, ts: new Date().toISOString() });

  const heartbeat = setInterval(() => {
    res.write(`: ping ${Date.now()}\n\n`);
  }, 15000);

  const client = { send };
  getChannel(businessId).add(client);
  getChannel("*").add(client);

  req.on("close", () => {
    clearInterval(heartbeat);
    getChannel(businessId).delete(client);
    getChannel("*").delete(client);
  });
}

export function publish(businessId, event, data) {
  for (const c of getChannel(businessId)) c.send(event, data);
  if (businessId !== "*") {
    for (const c of getChannel("*")) {
      if (!getChannel(businessId).has(c)) c.send(event, data);
    }
  }
}

export function publishCard(businessId, card) {
  publish(businessId, "prediction_card", card);
}

export function publishTick(businessId, summary) {
  publish(businessId, "tick_complete", summary);
}

export function publishAlert(businessId, alert) {
  publish(businessId, "alert", alert);
}
