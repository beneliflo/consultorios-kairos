// WhatsApp identifica a los celulares argentinos como 54 9 + área + número,
// sin el 0 ni el 15. Se guarda siempre en formato internacional: "+5491123456789".

export function normalizePhone(input: string): string | null {
  const raw = input.trim();
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  const international = raw.startsWith("+") || digits.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);

  if (international && !digits.startsWith("54")) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  // Un número local tiene 10 dígitos; con más de 11, un 54 inicial es el país.
  if (digits.startsWith("54") && (international || digits.length >= 12)) {
    digits = digits.slice(2);
    if (digits.startsWith("9")) digits = digits.slice(1);
  }
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 11 && digits.startsWith("9")) digits = digits.slice(1);

  if (digits.length === 12) {
    const areaLengths = digits.startsWith("11") ? [2] : [3, 4];
    const area = areaLengths.find((n) => digits.slice(n, n + 2) === "15");
    if (area) digits = digits.slice(0, area) + digits.slice(area + 2);
  }
  return digits.length === 10 ? `+549${digits}` : null;
}

export function formatPhone(phone: string | null): string {
  if (!phone) return "";
  const match = phone.match(/^\+549(11|\d{3})(\d+)(\d{4})$/);
  return match ? `${match[1]} ${match[2]}-${match[3]}` : phone;
}
