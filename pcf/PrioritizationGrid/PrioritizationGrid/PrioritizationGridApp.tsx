import * as React from "react";
import { IInputs } from "./generated/ManifestTypes";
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
    MessageBar,
    MessageBarBody,
    MessageBarTitle,
    Spinner,
} from "@fluentui/react-components";

type DataSet = ComponentFramework.PropertyTypes.DataSet;

export interface IPrioritizationGridProps {
    dataset: DataSet;
    context: ComponentFramework.Context<IInputs>;
    canEdit: boolean;
    parentTdp: number;
    parentEntityName: string;
    parentTdpField: string;
    parentFundedField: string;
    parentLookupField: string;
    width: number;
}

type RowEdits = Record<string, { validated?: number; funded?: number }>;

const VALIDATED = "validatedAmount";
const FUNDED = "fundedAmount";
const REQUESTED = "requestedAmount";
const UNFUNDED = "unfundedAmount";
const STATE = "state";

const fmt = (n: number) =>
    n.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 2 });

const columnDataField = (dataset: DataSet, alias: string): string | null => {
    const col = dataset.columns.find((c) => c.alias === alias || c.name === alias);
    return col?.name ?? null;
};

export const PrioritizationGridApp: React.FC<IPrioritizationGridProps> = (props) => {
    const { dataset, context, canEdit, parentTdp } = props;
    const [edits, setEdits] = React.useState<RowEdits>({});
    const [saving, setSaving] = React.useState<Record<string, boolean>>({});
    const [error, setError] = React.useState<string | null>(null);

    const validatedField = columnDataField(dataset, VALIDATED);
    const fundedField = columnDataField(dataset, FUNDED);

    const recordIds = dataset.sortedRecordIds;

    const getNumber = (recordId: string, alias: string): number => {
        const rec = dataset.records[recordId];
        const v = rec?.getValue(alias);
        return typeof v === "number" ? v : Number(v ?? 0) || 0;
    };

    const liveValidated = (id: string) => edits[id]?.validated ?? getNumber(id, VALIDATED);
    const liveFunded = (id: string) => edits[id]?.funded ?? getNumber(id, FUNDED);

    const totalRequested = recordIds.reduce((s, id) => s + getNumber(id, REQUESTED), 0);
    const totalValidated = recordIds.reduce((s, id) => s + liveValidated(id), 0);
    const totalFunded = recordIds.reduce((s, id) => s + liveFunded(id), 0);
    const totalUnfunded = recordIds.reduce(
        (s, id) => s + Math.max(0, getNumber(id, REQUESTED) - liveFunded(id)),
        0
    );
    const tdpRemaining = parentTdp - totalFunded;
    const overTdp = parentTdp > 0 && totalFunded > parentTdp;

    const commit = async (recordId: string, alias: "validated" | "funded", value: number) => {
        const fieldLogical = alias === "validated" ? validatedField : fundedField;
        if (!fieldLogical) {
            setError(`Could not resolve underlying field for ${alias}`);
            return;
        }
        // Cap funded so totals don't exceed TDP
        if (alias === "funded" && parentTdp > 0) {
            const sumOthers = recordIds
                .filter((id) => id !== recordId)
                .reduce((s, id) => s + liveFunded(id), 0);
            if (sumOthers + value > parentTdp) {
                setError(
                    `Funded total (${fmt(sumOthers + value)}) would exceed TDP of ${fmt(parentTdp)}`
                );
                return;
            }
        }
        setSaving((s) => ({ ...s, [recordId]: true }));
        setError(null);
        try {
            const entityName = dataset.getTargetEntityType();
            await context.webAPI.updateRecord(entityName, recordId, { [fieldLogical]: value });
            setEdits((e) => {
                const next = { ...e };
                delete next[recordId];
                return next;
            });
            dataset.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSaving((s) => ({ ...s, [recordId]: false }));
        }
    };

    const onCellChange = (recordId: string, alias: "validated" | "funded", raw: string) => {
        const num = raw === "" ? 0 : Number(raw);
        if (Number.isNaN(num)) return;
        setEdits((e) => ({ ...e, [recordId]: { ...e[recordId], [alias]: num } }));
    };

    const onCellBlur = (recordId: string, alias: "validated" | "funded") => {
        const pending = edits[recordId]?.[alias];
        if (pending === undefined) return;
        const original = getNumber(recordId, alias === "validated" ? VALIDATED : FUNDED);
        if (pending === original) {
            setEdits((e) => {
                const next = { ...e };
                if (next[recordId]) {
                    delete next[recordId][alias];
                    if (Object.keys(next[recordId]).length === 0) delete next[recordId];
                }
                return next;
            });
            return;
        }
        void commit(recordId, alias, pending);
    };

    return (
        <FluentProvider theme={webLightTheme}>
            <div className="apg-root" style={{ width: props.width }}>
                {dataset.loading ? (
                    <Spinner label="Loading prioritizations..." />
                ) : (
                    <>
                        {error && (
                            <MessageBar intent="error" className="apg-messagebar">
                                <MessageBarBody>
                                    <MessageBarTitle>Cannot save</MessageBarTitle>
                                    {error}
                                </MessageBarBody>
                            </MessageBar>
                        )}
                        {parentTdp > 0 && (
                            <div className={`apg-tdp ${overTdp ? "apg-tdp-over" : ""}`}>
                                <span>TDP: <strong>{fmt(parentTdp)}</strong></span>
                                <span>Funded: <strong>{fmt(totalFunded)}</strong></span>
                                <span>Remaining: <strong>{fmt(tdpRemaining)}</strong></span>
                            </div>
                        )}
                        <Table size="small" aria-label="Prioritizations" className="apg-table">
                            <TableHeader>
                                <TableRow>
                                    <TableHeaderCell>State</TableHeaderCell>
                                    <TableHeaderCell>Requested</TableHeaderCell>
                                    <TableHeaderCell>Validated</TableHeaderCell>
                                    <TableHeaderCell>Funded</TableHeaderCell>
                                    <TableHeaderCell>Unfunded</TableHeaderCell>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recordIds.map((id) => {
                                    const rec = dataset.records[id];
                                    const stateRef = rec.getValue(STATE) as
                                        | ComponentFramework.EntityReference
                                        | undefined;
                                    const stateName = stateRef?.name ?? "—";
                                    const requested = getNumber(id, REQUESTED);
                                    const validated = liveValidated(id);
                                    const funded = liveFunded(id);
                                    const unfunded = Math.max(0, requested - funded);
                                    return (
                                        <TableRow key={id}>
                                            <TableCell>{stateName}</TableCell>
                                            <TableCell>{fmt(requested)}</TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    value={String(validated)}
                                                    disabled={!canEdit || saving[id]}
                                                    onChange={(_, d) =>
                                                        onCellChange(id, "validated", d.value)
                                                    }
                                                    onBlur={() => onCellBlur(id, "validated")}
                                                    appearance={canEdit ? "outline" : "filled-darker"}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    value={String(funded)}
                                                    disabled={!canEdit || saving[id]}
                                                    onChange={(_, d) =>
                                                        onCellChange(id, "funded", d.value)
                                                    }
                                                    onBlur={() => onCellBlur(id, "funded")}
                                                    appearance={canEdit ? "outline" : "filled-darker"}
                                                />
                                            </TableCell>
                                            <TableCell>{fmt(unfunded)}</TableCell>
                                        </TableRow>
                                    );
                                })}
                                <TableRow className="apg-totals">
                                    <TableCell><strong>Total</strong></TableCell>
                                    <TableCell><strong>{fmt(totalRequested)}</strong></TableCell>
                                    <TableCell><strong>{fmt(totalValidated)}</strong></TableCell>
                                    <TableCell><strong>{fmt(totalFunded)}</strong></TableCell>
                                    <TableCell><strong>{fmt(totalUnfunded)}</strong></TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </>
                )}
            </div>
        </FluentProvider>
    );
};
