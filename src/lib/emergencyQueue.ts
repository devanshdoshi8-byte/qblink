export interface PriorityVisitorLike {
  id?: string;
  token_number: number | null;
  status: string;
  is_priority?: boolean | null;
}

/**
 * Sorts waiting visitors so priority/emergency cases always appear ahead of
 * routine walk-ins/QR joins, preserving token_number order within each tier.
 */
export function sortWaitingWithPriority<T extends { is_priority?: boolean | null; token_number: number }>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) => {
    const pa = a.is_priority ? 1 : 0;
    const pb = b.is_priority ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return a.token_number - b.token_number;
  });
}

/**
 * Counts how many waiting visitors are ahead of `myToken`, accounting for
 * priority/emergency visitors who jump ahead of routine tokens.
 */
export function computeAheadWithPriority<T extends PriorityVisitorLike>(
  rows: T[],
  myToken: number | null,
  myVisitorId?: string | null
): { ahead: number; hasPriorityAhead: boolean } {
  const mine =
    (myVisitorId ? rows.find((r) => r.id === myVisitorId) : undefined) ??
    (myToken !== null ? rows.find((r) => r.token_number === myToken) : undefined);

  const myIsPriority = Boolean(mine?.is_priority);
  const waitingRows = rows.filter((r) => r.status === "waiting" && typeof r.token_number === "number");
  const hasCalledPriority = rows.some(
    (r) => r.status === "called" && Boolean(r.is_priority) && r.id !== mine?.id
  );

  if (myToken === null) {
    const hasPriorityWaiting = waitingRows.some((r) => Boolean(r.is_priority));
    return {
      ahead: waitingRows.length,
      hasPriorityAhead: hasCalledPriority || hasPriorityWaiting,
    };
  }

  let ahead = 0;
  let hasPriorityWaitingAhead = false;

  for (const r of waitingRows) {
    if (r.id && mine?.id && r.id === mine.id) continue;
    const n = r.token_number as number;
    const rPriority = Boolean(r.is_priority);

    if (myIsPriority) {
      if (rPriority && n < myToken) ahead++;
    } else {
      if (rPriority) {
        ahead++;
        hasPriorityWaitingAhead = true;
      } else if (n < myToken) {
        ahead++;
      }
    }
  }

  return {
    ahead,
    hasPriorityAhead: !myIsPriority && (hasCalledPriority || hasPriorityWaitingAhead),
  };
}
