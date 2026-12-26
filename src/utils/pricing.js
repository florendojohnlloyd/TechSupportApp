// SR 2's final price check (owner, 2026-12-26): the price of each part used and of the service, whether the client pays
// the standard price or a special one, and the 12% VAT. Saved on the ticket's report as `pricing`. The portal counts the
// same way (modules/scheduler/utils/report-pricing.ts): change both together.

const VAT_RATE = 0.12;
const cents = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const peso = (n) => `₱${Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The parts ticked as used on site, a part named twice counted together: [{ name, qty }]. */
export const usedPartsOf = (t) => {
  const byName = new Map();
  for (const p of [...(t.backupParts || []), ...(t.partsRequests || []).flatMap(r => r.parts || [])]) {
    if (p.usedOnSite && !p.off) byName.set(p.name, (byName.get(p.name) || 0) + (Number(p.qty) || 1));
  }
  return [...byName].map(([name, qty]) => ({ name, qty }));
};

/** Net of VAT, VAT and total, each to the centavo. vat 'in' = the prices already have it, 'ex' = it is added on top. */
export const priceTotals = ({ vat, lines, service }) => {
  const sum = cents(lines.reduce((t, l) => t + cents(l.qty * l.price), 0) + service);
  if (vat === 'ex') {
    const tax = cents(sum * VAT_RATE);
    return { net: sum, vat: tax, total: cents(sum + tax) };
  }
  const net = cents(sum / (1 + VAT_RATE));
  return { net, vat: cents(sum - net), total: sum };
};

/** The lines of a price check as [label, amount] rows, for the screens, the print and the email. */
export const priceRows = (p) => {
  const t = priceTotals(p);
  return [
    [p.vat === 'in' ? 'Net of VAT' : 'Subtotal', peso(t.net)],
    [p.vat === 'in' ? 'VAT 12% (included)' : 'VAT 12% (added)', peso(t.vat)],
    ['Total', peso(t.total)],
  ];
};

/** "₱5,600.00 (12% VAT included: ₱600.00)" */
export const totalText = (p) => {
  const t = priceTotals(p);
  return `${peso(t.total)} (12% VAT ${p.vat === 'in' ? 'included' : 'added'}: ${peso(t.vat)})`;
};

export const priceLabel = (p) => (p.clientPrice === 'special' ? 'Special price' : 'Standard price');

/** The ticket's price check, or null. One from before the arrival is an earlier visit's: this visit's charge counts. */
export const pricingOf = (t) => (t.pricing && !(t.arrivalAt && t.pricing.at < t.arrivalAt) ? t.pricing : null);

/** The parts used are no longer those of the price check (one ticked or unticked after it): the prices need another look. */
export const pricesOutdated = (t) => {
  const key = (list) => JSON.stringify(list.map(l => [l.name, l.qty]).sort());
  const pricing = pricingOf(t);
  return !!pricing && key(usedPartsOf(t)) !== key(pricing.lines);
};

/** The report's pictures (SR 2 and references), without those taken off again. */
export const photosOf = (t) => (t.photos || []).filter(p => !p.off);
export const PHOTO_LABEL = { sr2: 'SR 2', reference: 'Reference' };
