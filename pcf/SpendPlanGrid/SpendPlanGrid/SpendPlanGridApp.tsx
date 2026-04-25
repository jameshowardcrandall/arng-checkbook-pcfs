import * as React from "react";
import {
    FluentProvider,
    webLightTheme,
    Table,
    TableHeader,
    TableHeaderCell,
    TableRow,
    TableBody,
    TableCell,
    Input,
    Spinner,
    MessageBar,
    MessageBarBody,
    MessageBarTitle,
    Badge,
} from "@fluentui/react-components";
import { SpendPlanRecord } from "./types";

export interface ISpendPlanGridProps {
    record: SpendPlanRecord | null;
    children: SpendPlanRecord[];
    actuals: Record<string, number>;
    canEdit: boolean;
    loaded: boolean;
    error: string | null;
    months: string[];
    width: number;
    saveMonth: (month: string, value: number) => Promise<void>;
}

const MONTH_LABELS: Record<string, string> = {
    book_october: "Oct",
    book_november: "Nov",
    book_december: "Dec",
    book_january: "Jan",
    book_february: "Feb",
    book_march: "Mar",
    book_april: "Apr",
    book_may: "May",
    book_june: "Jun",
    book_july: "Jul",
    book_august: "Aug",
    book_september: "Sep",
};

const fmt = (n: number) =>
    n.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const SpendPlanGridApp: React.FC<ISpendPlanGridProps> = (props) => {
    const { record, children, actuals, canEdit, loaded, error, months, saveMonth } = props;
    const [edits, setEdits] = React.useState<Record<string, string>>({});
    const [saving, setSaving] = React.useState<Record<string, boolean>>({});
    const [saveError, setSaveError] = React.useState<string | null>(null);

    if (!loaded) {
        return (
            <FluentProvider theme={webLightTheme}>
                <div className="aspg-root"><Spinner label="Loading spend plan..." /></div>
            </FluentProvider>
        );
    }

    if (error || !record) {
        return (
            <FluentProvider theme={webLightTheme}>
                <div className="aspg-root">
                    <MessageBar intent="error">
                        <MessageBarBody>
                            <MessageBarTitle>Cannot load spend plan</MessageBarTitle>
                            {error ?? "No record returned."}
                        </MessageBarBody>
                    </MessageBar>
                </div>
            </FluentProvider>
        );
    }

    const isRollup = record.isParent && children.length > 0;

    const plannedFor = (m: string): number => {
        if (isRollup) return children.reduce((s, c) => s + (c.months[m] || 0), 0);
        const pending = edits[m];
        if (pending !== undefined) {
            const n = Number(pending);
            return Number.isFinite(n) ? n : record.months[m];
        }
        return record.months[m];
    };

    const actualFor = (m: string): number => actuals[m] ?? 0;
    const varianceFor = (m: string): number => actualFor(m) - plannedFor(m);

    const onChange = (m: string, raw: string) => {
        setEdits((e) => ({ ...e, [m]: raw }));
    };

    const onBlur = async (m: string) => {
        const raw = edits[m];
        if (raw === undefined) return;
        const val = raw === "" ? 0 : Number(raw);
        if (!Number.isFinite(val) || val === record.months[m]) {
            setEdits((e) => {
                const next = { ...e };
                delete next[m];
                return next;
            });
            return;
        }
        setSaving((s) => ({ ...s, [m]: true }));
        setSaveError(null);
        try {
            await saveMonth(m, val);
            setEdits((e) => {
                const next = { ...e };
                delete next[m];
                return next;
            });
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : String(err));
        } finally {
            setSaving((s) => ({ ...s, [m]: false }));
        }
    };

    const totalPlanned = months.reduce((s, m) => s + plannedFor(m), 0);
    const totalActual = months.reduce((s, m) => s + actualFor(m), 0);
    const totalVariance = totalActual - totalPlanned;

    return (
        <FluentProvider theme={webLightTheme}>
            <div className="aspg-root" style={{ width: props.width }}>
                <div className="aspg-header">
                    <strong>{record.name || "Spend Plan"}</strong>
                    {isRollup && <Badge appearance="filled" color="informative">Roll-up of {children.length} child plan{children.length === 1 ? "" : "s"}</Badge>}
                </div>
                {saveError && (
                    <MessageBar intent="error" className="aspg-messagebar">
                        <MessageBarBody>
                            <MessageBarTitle>Save failed</MessageBarTitle>
                            {saveError}
                        </MessageBarBody>
                    </MessageBar>
                )}
                <Table size="small" aria-label="Spend Plan" className="aspg-table">
                    <TableHeader>
                        <TableRow>
                            <TableHeaderCell></TableHeaderCell>
                            {months.map((m) => (
                                <TableHeaderCell key={m}>{MONTH_LABELS[m]}</TableHeaderCell>
                            ))}
                            <TableHeaderCell>Total</TableHeaderCell>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow>
                            <TableCell><strong>Planned</strong>{isRollup && <span className="aspg-rollup-tag"> (auto)</span>}</TableCell>
                            {months.map((m) => (
                                <TableCell key={m} className="aspg-cell">
                                    {isRollup ? (
                                        <span>{fmt(plannedFor(m))}</span>
                                    ) : (
                                        <Input
                                            type="number"
                                            value={edits[m] ?? String(record.months[m] ?? 0)}
                                            disabled={!canEdit || saving[m]}
                                            onChange={(_, d) => onChange(m, d.value)}
                                            onBlur={() => void onBlur(m)}
                                            appearance={canEdit ? "outline" : "filled-darker"}
                                        />
                                    )}
                                </TableCell>
                            ))}
                            <TableCell><strong>{fmt(totalPlanned)}</strong></TableCell>
                        </TableRow>
                        <TableRow>
                            <TableCell><strong>Actual</strong><div className="aspg-rollup-tag">GFEBS</div></TableCell>
                            {months.map((m) => (
                                <TableCell key={m}>{fmt(actualFor(m))}</TableCell>
                            ))}
                            <TableCell><strong>{fmt(totalActual)}</strong></TableCell>
                        </TableRow>
                        <TableRow>
                            <TableCell><strong>Variance</strong></TableCell>
                            {months.map((m) => {
                                const v = varianceFor(m);
                                return (
                                    <TableCell key={m} className={v < 0 ? "aspg-neg" : v > 0 ? "aspg-pos" : ""}>
                                        {fmt(v)}
                                    </TableCell>
                                );
                            })}
                            <TableCell className={totalVariance < 0 ? "aspg-neg" : totalVariance > 0 ? "aspg-pos" : ""}>
                                <strong>{fmt(totalVariance)}</strong>
                            </TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
                {isRollup && (
                    <details className="aspg-children">
                        <summary>Child spend plans ({children.length})</summary>
                        <Table size="extra-small">
                            <TableHeader>
                                <TableRow>
                                    <TableHeaderCell>Name</TableHeaderCell>
                                    {months.map((m) => (
                                        <TableHeaderCell key={m}>{MONTH_LABELS[m]}</TableHeaderCell>
                                    ))}
                                    <TableHeaderCell>Total</TableHeaderCell>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {children.map((c) => {
                                    const total = months.reduce((s, m) => s + (c.months[m] || 0), 0);
                                    return (
                                        <TableRow key={c.id}>
                                            <TableCell>{c.name}</TableCell>
                                            {months.map((m) => (
                                                <TableCell key={m}>{fmt(c.months[m] || 0)}</TableCell>
                                            ))}
                                            <TableCell>{fmt(total)}</TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </details>
                )}
            </div>
        </FluentProvider>
    );
};
