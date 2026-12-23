/** Which of the six shooting zones a spot is in. Court feet: x 0-50 with the basket at 25, y 0 at the basket. */
export function zoneOf(x: number, y: number, three: boolean): number {
  if (three) return y <= 9 && x <= 5 ? 3 : y <= 9 && x >= 45 ? 4 : 5;
  if (Math.hypot(x - 25, y) <= 4.5) return 0;
  return x >= 17 && x <= 33 && y <= 14 ? 1 : 2;
}
