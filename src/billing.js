export const SELLER = {
  name: process.env.SELLER_NAME || 'Thehrav Furniture',
  address: process.env.SELLER_ADDRESS || 'Gwalior, Madhya Pradesh',
  state: process.env.SELLER_STATE || 'Madhya Pradesh',
  gstin: process.env.SELLER_GSTIN || '',
};

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
  'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka',
  'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

// Shelf prices include GST, so the tax is worked back out of the line total.
export function splitLine(unitPrice, quantity, gstRate) {
  const lineTotal = unitPrice * quantity;
  let taxable = Math.round((lineTotal * 100) / (100 + gstRate));
  // Keep the tax an even number of paise so CGST and SGST are always equal.
  if ((lineTotal - taxable) % 2 !== 0) taxable += 1;
  return { lineTotal, taxable, tax: lineTotal - taxable };
}

export function totalsFor(lines, shipState) {
  const taxable = lines.reduce((sum, l) => sum + l.taxable, 0);
  const tax = lines.reduce((sum, l) => sum + l.tax, 0);
  const sameState = shipState === SELLER.state;
  return {
    taxable,
    cgst: sameState ? tax / 2 : 0,
    sgst: sameState ? tax / 2 : 0,
    igst: sameState ? 0 : tax,
    total: taxable + tax,
  };
}

// Indian financial year (April to March) in IST, e.g. "2026-27".
export function financialYear(date = new Date()) {
  const ist = new Date(date.getTime() + 5.5 * 3600 * 1000);
  const start = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
