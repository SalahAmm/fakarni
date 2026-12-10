export function pointsForPurchase(totalDa: number, pointsPer100Da: number): number {
  if (!Number.isFinite(totalDa) || !Number.isFinite(pointsPer100Da)) return 0;
  if (totalDa <= 0 || pointsPer100Da <= 0) return 0;
  return Math.max(0, Math.floor((totalDa * pointsPer100Da) / 100));
}

export function canRedeemPoints(balance: number, points: number): boolean {
  return Number.isInteger(points) && points > 0 && balance >= points;
}

export function remainingPoints(balance: number, points: number): number {
  return Math.max(0, balance - points);
}
