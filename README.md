# ARNG Checkbook PCFs

Power Apps Component Framework controls for the ARNG Checkbook Dataverse solution.

## What's here

| Path | What |
| --- | --- |
| `pcf/PrioritizationGrid/` | Editable dataset PCF for the **Prioritizations** subgrid on the Requirement Funding form. NPM-style editable Validated/Funded cells with TDP-cap validation and live totals. |
| `pcf/SpendPlanGrid/` | Field PCF for the Spend Plan form. 12-month grid (Oct→Sep) × 3 rows (Planned / Actual / Variance) with auto-roll-up when the record is a parent RF spend plan. |
| `pcf/solution/` | Wrapper Dataverse solution project that packages both PCFs. |
| `solution/` | Unpacked source of the upstream `ARNGCheckbook` solution (unmanaged, v1.11.0.29). |
| `dist/ARNGCheckbookPCFs_managed.zip` | Deployable managed solution containing both PCFs (~12 KB). |
| `dist/ARNGCheckbookPCFs_unmanaged.zip` | Same, unmanaged. |
| `dist/ARNGCheckbook_repacked.zip` | Round-trip repack of the upstream solution from `solution/`. |

The PCFs only reference base-solution entities (`book_requirementfunding`, `book_prioritization`, `book_spendplan`), so the missing APMO / ghost-column-profile dependencies in the upstream solution don't block PCF deployment.

## Quick start

Prereqs: Node 22+, .NET 10 SDK, `pac` CLI.

```bash
# build PCFs
cd pcf/PrioritizationGrid && npm install && npm run build && cd -
cd pcf/SpendPlanGrid && npm install && npm run build && cd -

# build deployable solution zip
cd pcf/solution && dotnet build -c Release && cd -
# managed zip lands at pcf/solution/bin/Release/solution.zip

# OR push individually for fast iteration
cd pcf/PrioritizationGrid && pac pcf push --publisher-prefix book && cd -
cd pcf/SpendPlanGrid    && pac pcf push --publisher-prefix book && cd -
```

## Local preview

Each PCF has a Browsersync-backed test harness:

```bash
cd pcf/PrioritizationGrid && npm start watch  # http://localhost:8181
cd pcf/SpendPlanGrid       && npm start watch  # http://localhost:8182
```

The harness is mock-only — Web API calls (parent TDP fetch, role gating, child spend plan roll-up) light up only inside a real form.

## Wiring the controls into forms

See [`pcf/README.md`](pcf/README.md) for the per-PCF property bindings and form-designer steps.

## What still needs finalization

- Pass actual NPM security-role names via the `editorRoleName` PCF property.
- Wire GFEBS actuals into `SpendPlanGrid` (currently the Actual row is zeros — render layer is ready).
- If the business rule says Funded ≤ Validated per row, add that check in `PrioritizationGridApp.tsx#commit`.
- If you re-pack the upstream solution for import, the missing dependencies in `dist/log_dependencies.txt` (APMO RVB tables, two ghost-column profiles) need to either be present in the target env or stripped from the customizations.
