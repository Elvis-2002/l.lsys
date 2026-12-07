// Decides what each role may write to the cloud and rebuilds the full picture when reading.
// Buying costs live in the admin-only "costs" collection, and expenses/supplier payments live in "expenses",
// so attendants never receive buying costs, profit, expenses, or creditor/supplier payment data.
const SAFE_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const strip = (o, keys) => {
  const r = {};
  Object.keys(o || {}).forEach(k => {
    if (k === "__proto__" || k === "constructor" || k === "prototype") return;
    if (keys.indexOf(k) > -1) return;
    if (k === "img") {
      if (typeof o[k] === "string" && o[k].length <= 200000 && SAFE_IMG.test(o[k])) r[k] = o[k];
      return;
    }
    r[k] = o[k];
  });
  return r;
};

// Returns [[path, data, options?], ...] to write for one record.
export function writesFor(col, o, role) {
  if (!o || o.id == null) return [];
  const id = String(o.id).replace(/[^A-Za-z0-9_-]/g, "");
  if (!id) return [];
  const admin = role === "admin", w = [];
  if (col === "products") {
    if (!admin) return w;
    w.push(["products/" + id, strip(o, ["cost"])]);
    w.push(["costs/p" + id, { id: "p" + id, cost: +o.cost || 0 }]);
  } else if (col === "bikes") {
    if (admin) {
      w.push(["bikes/" + id, strip(o, ["cost"])]);
      w.push(["costs/b" + id, { id: "b" + id, cost: +o.cost || 0 }]);
    } else {
      // Attendants can only mark a bicycle as sold or link a credit sale.
      const st = o.status === "Sold" ? "Sold" : "Available";
      w.push(["bikes/" + id, { status: st, soldDate: String(o.soldDate || ""), saleId: o.saleId || "" }, { merge: true }]);
    }
  } else if (col === "entries") {
    if (o.type === "Expense" || o.type === "CreditorPayment" || o.type === "SupplierBill") {
      if (admin) w.push(["expenses/" + id, strip(o, [])]);
    } else if (o.type === "Restock") {
      if (admin) {
        w.push(["entries/" + id, strip(o, ["price", "cost"])]);
        w.push(["costs/e" + id, { id: "e" + id, price: +o.price || 0 }]);
      }
    } else if (o.type === "Sale" || o.type === "Payment") {
      if (!admin && !(o.type === "Sale" || (o.type === "Payment" && o.dep))) return w;
      w.push(["entries/" + id, strip(o, ["cost"])]);
      if (admin && +o.cost) w.push(["costs/e" + id, { id: "e" + id, cost: +o.cost }]);
    }
  }
  return w;
}

// Paths to remove for one record (only administrators can delete).
export function deletesFor(col, id) {
  id = String(id).replace(/[^A-Za-z0-9_-]/g, "");
  if (!id) return [];
  if (col === "products") return ["products/" + id, "costs/p" + id];
  if (col === "bikes") return ["bikes/" + id, "costs/b" + id];
  return ["entries/" + id, "expenses/" + id, "costs/e" + id];
}

// Puts the cloud pieces back together into what the app shows.
// Voided entries (void === 1) are separated so they never reappear in active totals or stock.
export function mergeAll(raw) {
  const cost = {}; (raw.costs || []).forEach(c => { if (c && c.id) cost[c.id] = c; });
  const products = (raw.products || []).map(p => ({ ...strip(p, []), cost: cost["p" + p.id] ? +cost["p" + p.id].cost || 0 : 0 }));
  const bikes = (raw.bikes || []).map(b => ({ ...strip(b, []), cost: cost["b" + b.id] ? +cost["b" + b.id].cost || 0 : 0 }));
  const allEntries = (raw.entries || []).map(e => {
    const clean = strip(e, []);
    const c = cost["e" + clean.id];
    if (clean.type === "Restock") return { ...clean, price: c ? +c.price || 0 : 0 };
    return c && c.cost ? { ...clean, cost: +c.cost || 0 } : clean;
  }).concat((raw.expenses || []).map(e => strip(e, [])));
  const entries = [];
  const voided = [];
  allEntries.forEach(e => {
    if (e && e.void) voided.push(e);
    else if (e) entries.push(e);
  });
  return { products, bikes, entries, voided };
}
