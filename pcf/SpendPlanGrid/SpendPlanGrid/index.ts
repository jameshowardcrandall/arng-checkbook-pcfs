import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { SpendPlanGridApp, ISpendPlanGridProps } from "./SpendPlanGridApp";
import { SpendPlanRecord, MONTHS, ENTITY } from "./types";
import * as React from "react";

export class SpendPlanGrid implements ComponentFramework.ReactControl<IInputs, IOutputs> {
    private notifyOutputChanged: () => void;
    private context: ComponentFramework.Context<IInputs>;
    private record: SpendPlanRecord | null = null;
    private children: SpendPlanRecord[] = [];
    private actuals: Record<string, number> = {};
    private canEdit = false;
    private loaded = false;
    private loading = false;
    private error: string | null = null;

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void
    ): void {
        this.context = context;
        this.notifyOutputChanged = notifyOutputChanged;
        context.mode.trackContainerResize(true);
        void this.loadAll();
    }

    private async loadAll(): Promise<void> {
        if (this.loading) return;
        this.loading = true;
        try {
            await Promise.all([this.evaluateRoleGate(), this.loadRecord()]);
        } finally {
            this.loading = false;
            this.loaded = true;
            this.notifyOutputChanged();
        }
    }

    private async evaluateRoleGate(): Promise<void> {
        const roleName = (this.context.parameters.editorRoleName?.raw ?? "").trim();
        if (!roleName) {
            this.canEdit = true;
            return;
        }
        try {
            const userId = (this.context as unknown as { userSettings: { userId: string } }).userSettings.userId.replace(/[{}]/g, "");
            const fetchXml = `<fetch>
              <entity name="role">
                <attribute name="name" />
                <link-entity name="systemuserroles" from="roleid" to="roleid" intersect="true">
                  <filter>
                    <condition attribute="systemuserid" operator="eq" value="${userId}" />
                  </filter>
                </link-entity>
              </entity>
            </fetch>`;
            const result = await this.context.webAPI.retrieveMultipleRecords(
                "role",
                `?fetchXml=${encodeURIComponent(fetchXml)}`
            );
            this.canEdit = result.entities.some((r) => (r.name as string)?.toLowerCase() === roleName.toLowerCase());
        } catch {
            this.canEdit = false;
        }
    }

    private parseRecord(raw: ComponentFramework.WebApi.Entity): SpendPlanRecord {
        const rfField = this.context.parameters.rfLookupField.raw ?? "book_requirementfunding";
        const prioField = this.context.parameters.prioritizationLookupField.raw ?? "book_prioritization";
        const months: Record<string, number> = {};
        for (const m of MONTHS) months[m] = Number(raw[m] ?? 0);
        const rfId = (raw[`_${rfField}_value`] as string) ?? null;
        const prioId = (raw[`_${prioField}_value`] as string) ?? null;
        return {
            id: raw.book_spendplanid as string,
            name: (raw.book_name as string) ?? "",
            months,
            rfId,
            prioritizationId: prioId,
            isParent: !!rfId && !prioId,
        };
    }

    private async loadRecord(): Promise<void> {
        const recordId = (this.context.mode as unknown as { contextInfo?: { entityId?: string } }).contextInfo?.entityId;
        if (!recordId) {
            this.error = "Cannot determine current Spend Plan record id.";
            return;
        }
        const rfField = this.context.parameters.rfLookupField.raw ?? "book_requirementfunding";
        const prioField = this.context.parameters.prioritizationLookupField.raw ?? "book_prioritization";
        const select = `?$select=book_name,book_spendplanid,${MONTHS.join(",")},_${rfField}_value,_${prioField}_value`;
        try {
            const raw = await this.context.webAPI.retrieveRecord(ENTITY, recordId, select);
            this.record = this.parseRecord(raw);
            if (this.record.isParent && this.record.rfId) {
                await this.loadChildren(this.record.rfId, this.record.id);
            }
        } catch (e) {
            this.error = e instanceof Error ? e.message : String(e);
        }
    }

    private async loadChildren(rfId: string, parentId: string): Promise<void> {
        const rfField = this.context.parameters.rfLookupField.raw ?? "book_requirementfunding";
        const prioField = this.context.parameters.prioritizationLookupField.raw ?? "book_prioritization";
        const select = `$select=book_name,book_spendplanid,${MONTHS.join(",")},_${rfField}_value,_${prioField}_value`;
        const filter = `$filter=_${rfField}_value eq ${rfId} and _${prioField}_value ne null and book_spendplanid ne ${parentId}`;
        try {
            const result = await this.context.webAPI.retrieveMultipleRecords(
                ENTITY,
                `?${select}&${filter}`
            );
            this.children = result.entities.map((e) => this.parseRecord(e));
        } catch {
            this.children = [];
        }
    }

    public saveMonth = async (month: string, value: number): Promise<void> => {
        if (!this.record) return;
        await this.context.webAPI.updateRecord(ENTITY, this.record.id, { [month]: value });
        this.record.months[month] = value;
        this.notifyOutputChanged();
    };

    public updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
        this.context = context;
        const props: ISpendPlanGridProps = {
            record: this.record,
            children: this.children,
            actuals: this.actuals,
            canEdit: this.canEdit,
            loaded: this.loaded,
            error: this.error,
            months: MONTHS,
            width: context.mode.allocatedWidth ?? 1000,
            saveMonth: this.saveMonth,
        };
        return React.createElement(SpendPlanGridApp, props);
    }

    public getOutputs(): IOutputs {
        return {};
    }

    public destroy(): void {
        return;
    }
}
