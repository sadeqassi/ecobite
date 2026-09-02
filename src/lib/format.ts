export function formatCents(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

export function formatWindow(start: Date, end: Date) {
  const sameDay = start.toDateString() === end.toDateString();
  const dateFmt: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
  };
  const timeFmt: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  };
  const startStr = start.toLocaleString("en-US", { ...dateFmt, ...timeFmt });
  const endStr = sameDay
    ? end.toLocaleTimeString("en-US", timeFmt)
    : end.toLocaleString("en-US", { ...dateFmt, ...timeFmt });
  return `${startStr} – ${endStr}`;
}
