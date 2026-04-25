export interface SpendPlanRecord {
    id: string;
    name: string;
    months: Record<string, number>;
    rfId: string | null;
    prioritizationId: string | null;
    isParent: boolean;
}

export const MONTHS = [
    "book_october",
    "book_november",
    "book_december",
    "book_january",
    "book_february",
    "book_march",
    "book_april",
    "book_may",
    "book_june",
    "book_july",
    "book_august",
    "book_september",
];

export const ENTITY = "book_spendplan";
