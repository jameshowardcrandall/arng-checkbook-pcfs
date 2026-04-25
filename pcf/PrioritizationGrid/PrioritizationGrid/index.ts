import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { PrioritizationGridApp, IPrioritizationGridProps } from "./PrioritizationGridApp";
import * as React from "react";

export class PrioritizationGrid implements ComponentFramework.ReactControl<IInputs, IOutputs> {
    private notifyOutputChanged!: () => void;
    private context!: ComponentFramework.Context<IInputs>;
    private canEdit = false;
    private parentRecord: { tdp: number; funded: number; id: string | null } = { tdp: 0, funded: 0, id: null };
    private parentLoaded = false;

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void
    ): void {
        this.context = context;
        this.notifyOutputChanged = notifyOutputChanged;
        context.mode.trackContainerResize(true);
        void this.evaluateRoleGate();
    }

    private async evaluateRoleGate(): Promise<void> {
        const roleName = (this.context.parameters.editorRoleName?.raw ?? "").trim();
        if (!roleName) {
            this.canEdit = true;
            this.notifyOutputChanged();
            return;
        }
        try {
            const userId = (this.context as unknown as { userSettings: { userId: string } }).userSettings.userId.replace(/[{}]/g, "");
            // Pull this user's roles + role-name via systemuserroles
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
        this.notifyOutputChanged();
    }

    private async ensureParentLoaded(dataset: ComponentFramework.PropertyTypes.DataSet): Promise<void> {
        if (this.parentLoaded || dataset.sortedRecordIds.length === 0) return;
        const parentLookupField = this.context.parameters.parentLookupField.raw ?? "book_requirementfunding";
        const parentEntity = this.context.parameters.parentEntityName.raw ?? "book_requirementfunding";
        const tdpField = this.context.parameters.parentTdpField.raw ?? "book_newtdp";
        const fundedField = this.context.parameters.parentFundedField.raw ?? "book_newfundedamount";
        const firstId = dataset.sortedRecordIds[0];
        const rec = dataset.records[firstId];
        const parentRef = rec.getValue(parentLookupField) as ComponentFramework.EntityReference | undefined;
        if (!parentRef?.id) return;
        try {
            const idRaw = parentRef.id as unknown as { guid?: string } | string;
            const parentId = typeof idRaw === "string" ? idRaw : (idRaw.guid ?? "");
            const result = await this.context.webAPI.retrieveRecord(
                parentEntity,
                parentId,
                `?$select=${tdpField},${fundedField}`
            );
            this.parentRecord = {
                tdp: Number(result[tdpField] ?? 0),
                funded: Number(result[fundedField] ?? 0),
                id: parentId,
            };
            this.parentLoaded = true;
            this.notifyOutputChanged();
        } catch {
            // leave parentLoaded false — will retry next updateView
        }
    }

    public updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
        this.context = context;
        const dataset = context.parameters.prioritizations;
        if (!dataset.loading) void this.ensureParentLoaded(dataset);

        const props: IPrioritizationGridProps = {
            dataset,
            context,
            canEdit: this.canEdit,
            parentTdp: this.parentRecord.tdp,
            parentEntityName: context.parameters.parentEntityName.raw ?? "book_requirementfunding",
            parentTdpField: context.parameters.parentTdpField.raw ?? "book_newtdp",
            parentFundedField: context.parameters.parentFundedField.raw ?? "book_newfundedamount",
            parentLookupField: context.parameters.parentLookupField.raw ?? "book_requirementfunding",
            width: context.mode.allocatedWidth ?? 800,
        };
        return React.createElement(PrioritizationGridApp, props);
    }

    public getOutputs(): IOutputs {
        return {};
    }

    public destroy(): void {
        return;
    }
}
