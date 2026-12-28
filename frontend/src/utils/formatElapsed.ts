/** Formats the time between two epoch milliseconds as m:ss, or h:mm:ss from one hour. */
export function formatElapsed(from: number, to: number) {
  const total = Math.max(0, Math.floor((to - from) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
