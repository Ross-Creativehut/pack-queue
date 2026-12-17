// Dispatches a packed order's shipment in Unleashed with its An Post tracking number.
// Called by the app right after "Packed", and again from the Retry button.
// Needs Vercel environment variables UNLEASHED_API_ID and UNLEASHED_API_KEY (never committed).
// Optional: UNLEASHED_SHIPPING_COMPANY (default "An Post").
import crypto from "node:crypto";

const SB_URL = "https://xnlbdmydtkglmkmobmzn.supabase.co";
const SB_KEY = "sb_publishable_eJiYmh1-kEoqP-HiOKQ1zA_Krh14AUq";
const UL_URL = "https://api.unleashedsoftware.com";
const OPEN = ["Parked", "Placed", "Picking", "Picked", "Packed"];

/* ---------- Supabase, as the signed-in person ---------- */
async function sb(path, token, init = {}) {
  const r = await fetch(SB_URL + path, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error((body && (body.message || body.msg)) || "Supabase " + r.status);
  return body;
}

/* ---------- Unleashed ---------- */
function sign(query) {
  return crypto.createHmac("sha256", process.env.UNLEASHED_API_KEY).update(query).digest("base64");
}
async function ul(method, endpoint, query = "", body) {
  const r = await fetch(UL_URL + endpoint + (query ? "?" + query : ""), {
    method,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "api-auth-id": process.env.UNLEASHED_API_ID,
      "api-auth-signature": sign(query),
      "client-type": "CreativeHut/pack-queue",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) throw new Error("Unleashed said: " + ulError(data, r.status));
  return data;
}
function ulError(d, status) {
  if (!d) return "error " + status;
  if (typeof d === "string") return d.slice(0, 300);
  if (Array.isArray(d.Items) && d.Items.length) return d.Items.map(i => i.Description || i.ErrorCode).join("; ");
  return d.Description || d.Message || d.message || "error " + status;
}

const today = () => new Date().toISOString().slice(0, 10);
const qtyOf = l => Number(l.ShipmentQty ?? 0);

export async function dispatchInUnleashed(orderNumber, tracking) {
  const company = { Name: process.env.UNLEASHED_SHIPPING_COMPANY || "An Post" };
  const q = "orderNumber=" + encodeURIComponent(orderNumber);

  const so = ((await ul("GET", "/SalesOrders", q)) || {}).Items?.[0];
  if (!so) return { ok: false, detail: orderNumber + " wasn't found in Unleashed." };

  const shipments = ((await ul("GET", "/SalesShipments", q)) || {}).Items || [];
  const done = shipments.find(s => (s.TrackingNumber || "").toUpperCase() === tracking);
  if (done) return { ok: true, detail: "Already in Unleashed as " + (done.ShipmentNumber || "a shipment") + ".", shipment: done.ShipmentNumber };

  const open = shipments.filter(s => OPEN.includes(s.ShipmentStatus));
  if (open.length > 1) return { ok: false, detail: orderNumber + " has " + open.length + " open shipments in Unleashed. Dispatch the right one there." };

  if (open.length === 1) {
    // PUT overwrites the whole shipment, so send it back with every line, changing only what we mean to.
    const s = open[0];
    const body = {
      ...s,
      ShipmentStatus: "Dispatched",
      TrackingNumber: tracking,
      ShippingCompany: s.ShippingCompany && (s.ShippingCompany.Guid || s.ShippingCompany.Name) ? s.ShippingCompany : company,
      DispatchDate: today(),
      SalesShipmentLines: (s.SalesShipmentLines || []).map(l => ({
        Guid: l.Guid, Product: { ProductCode: l.Product?.ProductCode, Guid: l.Product?.Guid },
        ShipmentQty: l.ShipmentQty, SalesOrderLineNumber: l.SalesOrderLineNumber,
        BatchNumbers: l.BatchNumbers, SerialNumbers: l.SerialNumbers,
      })),
    };
    const r = await ul("PUT", "/SalesShipments/" + s.Guid, "", body);
    return { ok: true, detail: "Dispatched " + (r?.ShipmentNumber || s.ShipmentNumber) + " in Unleashed.", shipment: r?.ShipmentNumber || s.ShipmentNumber };
  }

  // No open shipment: ship whatever hasn't gone out yet.
  // Earlier dispatched quantities count against their order line, or against the product if no line is given.
  const byLine = {}, byCode = {};
  for (const s of shipments) if (s.ShipmentStatus === "Dispatched")
    for (const l of s.SalesShipmentLines || []) {
      if (l.SalesOrderLineNumber != null) byLine[l.SalesOrderLineNumber] = (byLine[l.SalesOrderLineNumber] || 0) + qtyOf(l);
      else if (l.Product?.ProductCode) byCode[l.Product.ProductCode] = (byCode[l.Product.ProductCode] || 0) + qtyOf(l);
    }
  const lines = (so.SalesOrderLines || [])
    .filter(l => l.Product?.ProductCode && !l.LineType)   // charges (freight etc.) aren't shipped
    .map(l => {
      const code = l.Product.ProductCode, ordered = Number(l.OrderQuantity || 0);
      let left = ordered - (byLine[l.LineNumber] || 0);
      const fromCode = Math.min(left, byCode[code] || 0);
      left -= fromCode; if (fromCode) byCode[code] -= fromCode;
      return { Product: { ProductCode: code }, ShipmentQty: +left.toFixed(4), SalesOrderLineNumber: l.LineNumber };
    })
    .filter(l => l.ShipmentQty > 0);
  if (!lines.length) return { ok: false, detail: "Everything on " + orderNumber + " has already been shipped in Unleashed." };

  const r = await ul("POST", "/SalesShipments", "", {
    Guid: crypto.randomUUID(),
    OrderNumber: orderNumber,
    ShipmentStatus: "Dispatched",
    TrackingNumber: tracking,
    ShippingCompany: company,
    DispatchDate: today(),
    SalesShipmentLines: lines,
  });
  return { ok: true, detail: "Created and dispatched " + (r?.ShipmentNumber || "a shipment") + " in Unleashed.", shipment: r?.ShipmentNumber };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, detail: "POST only" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const order = (req.body && req.body.order) || "";
  if (!token || !order) return res.status(400).json({ ok: false, detail: "Missing sign-in or order number." });

  let row;
  try {
    const me = await sb("/rest/v1/rpc/me", token, { method: "POST", body: "{}" });
    if (!me || !(Array.isArray(me) ? me[0]?.email : me.email)) return res.status(403).json({ ok: false, detail: "Not on the staff list." });
    [row] = await sb("/rest/v1/orders?select=order_number,state,tracking_number,unleashed_state&order_number=eq." + encodeURIComponent(order), token);
  } catch (e) {
    return res.status(401).json({ ok: false, detail: String(e.message || e) });
  }
  if (!row) return res.status(404).json({ ok: false, detail: "No such order." });
  if (row.state !== "packed" || !row.tracking_number) return res.status(409).json({ ok: false, detail: "Only packed orders with a tracking number are sent to Unleashed." });
  if (row.unleashed_state === "synced") return res.status(200).json({ ok: true, detail: "Already in Unleashed." });
  if (!process.env.UNLEASHED_API_ID || !process.env.UNLEASHED_API_KEY)
    return res.status(503).json({ ok: false, configured: false, detail: "Unleashed isn't connected yet." });

  let result;
  try { result = await dispatchInUnleashed(order, row.tracking_number); }
  catch (e) { result = { ok: false, detail: String(e.message || e) }; }

  try {
    await sb("/rest/v1/rpc/record_unleashed_sync", token, {
      method: "POST",
      body: JSON.stringify({ p_order: order, p_ok: result.ok, p_detail: result.detail, p_shipment: result.shipment || null }),
    });
  } catch (e) { result.detail += " (Couldn't save the result: " + (e.message || e) + ")"; }
  res.status(result.ok ? 200 : 502).json(result);
}
