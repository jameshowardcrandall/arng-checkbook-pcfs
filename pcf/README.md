# ARNG Checkbook PCF Components

Two PCFs that target the unpacked `ARNGCheckbook` solution at `../solution/`.

| PCF | Type | Where it goes | What it does |
| --- | --- | --- | --- |
| **PrioritizationGrid** | dataset, React, virtual | `book_requirementfunding` form → replace the **prioritizations** subgrid | Editable Validated + Funded amount cells per state. Live footer totals matching the screenshot. Live "Funded vs TDP remaining" indicator. Refuses to commit a Funded edit that would push the parent's funded total over `book_newtdp`. |
| **SpendPlanGrid** | field, React, virtual | `book_spendplan` form → bind to `book_name` (or any text field) | 12-month grid (Oct → Sep) with three rows: **Planned** (editable, writes to `book_october..book_september`), **Actual** (placeholder wired for GFEBS), **Variance** (computed). When the record is a parent RF spend plan with child Prioritization spend plans, the Planned row becomes read-only and shows the rolled-up sum, with a collapsible breakdown of the children. |

Both PCFs use Fluent UI v9 (already a Power Platform platform-library so it doesn't bloat the bundle).

## Field-name assumptions (configurable on each PCF instance)

These default to the active `book_new*` decimal fields used on the current form. If your finalized schema uses different logical names, override them in the PCF property panel — no code change needed.

**PrioritizationGrid input properties**
- `parentTdpField` — default `book_newtdp`
- `parentFundedField` — default `book_newfundedamount`
- `parentEntityName` — default `book_requirementfunding`
- `parentLookupField` — default `book_requirementfunding` (lookup on `book_prioritization`)
- `editorRoleName` — leave blank to allow all users; set to a security-role name (e.g. `NPM`) to gate edits

**PrioritizationGrid dataset bindings** (set on the subgrid's "Edit Properties" pane)
- `state` → `book_state`
- `requestedAmount` → `book_requestedamount` (or `book_newrequestedamount`)
- `validatedAmount` → `book_newvalidatedamount`
- `fundedAmount` → `book_newfundedamounttdp`
- `unfundedAmount` → `book_newunfundedamount`

**SpendPlanGrid input properties**
- `rfLookupField` — default `book_requirementfunding`
- `prioritizationLookupField` — default `book_prioritization`
- `ufrLookupField` — default `book_unfundedrequest`
- `editorRoleName` — same as above

The 12 monthly fields (`book_october` → `book_september`) are hard-coded since they're entity-fixed in `book_spendplan`. If those names differ in your env, change `MONTHS` in `SpendPlanGrid/types.ts`.

## Build & deploy

Prereqs: Node 22, .NET 10 SDK, `pac` CLI on PATH (`~/.dotnet/tools/pac` on this machine).

```bash
# build both
cd PrioritizationGrid && npm run build && cd -
cd SpendPlanGrid && npm run build && cd -

# auth + push (each project has its own pcfproj)
~/.dotnet/tools/pac auth create --environment <your env url>

cd PrioritizationGrid && ~/.dotnet/tools/pac pcf push --publisher-prefix book && cd -
cd SpendPlanGrid && ~/.dotnet/tools/pac pcf push --publisher-prefix book && cd -
```

`pac pcf push` creates/updates a temp solution containing just the control. Once it's in your env you can add the control to:

- **PrioritizationGrid** → open the `book_requirementfunding` main form in the form designer → click the `prioritizations` subgrid → **Components** → **+ Component** → **Get more components** → pick `ARNGCheckbook.PrioritizationGrid` → set the dataset column bindings + the input properties listed above.
- **SpendPlanGrid** → open the `book_spendplan` main form → click any text field (e.g. `book_name`) → **Components** → add `ARNGCheckbook.SpendPlanGrid`. Hide the underlying field label if you want a clean look.

## Solution-dependency note

The unpacked solution depends on a bunch of APMO/ghost-column profile components (see `../log.txt`) that aren't on this machine. Those are unrelated to PCF dev — the PCFs only reference `book_requirementfunding`, `book_prioritization`, and `book_spendplan`, all of which are owned by your solution. Build/push works without resolving those dependencies. When you import these PCFs to your real env, they'll attach to the existing entities and just work.

## Things you'll likely want to finalize

1. **Role gating** — pass the actual NPM role name(s) via `editorRoleName`. If you need OR-of-multiple-roles, change `evaluateRoleGate` in each `index.ts` to accept a comma-separated list.
2. **GFEBS actuals** — `SpendPlanGrid` currently shows a zero "Actual" row. Wire it up by populating `this.actuals` in `index.ts` from wherever GFEBS data lives in Dataverse (custom table? virtual table? Dataflow staging?). The render layer already supports it.
3. **Roll-up writeback** — currently when a child spend plan saves, the parent row is recomputed on next form load. If you want live re-render, either trigger a parent refresh (Xrm.Page) or model the parent as a calculated row.
4. **Funded > Validated rule** — current code refuses Funded > TDP. If business rule says Funded ≤ Validated per row, add that check in `commit()` in `PrioritizationGridApp.tsx`.
5. **Currency formatting** — uses USD by default; swap `'USD'` if needed.

## Project structure

```
pcf/
  PrioritizationGrid/
    PrioritizationGrid/
      ControlManifest.Input.xml
      index.ts
      PrioritizationGridApp.tsx
      css/PrioritizationGrid.css
    package.json
    tsconfig.json
  SpendPlanGrid/
    SpendPlanGrid/
      ControlManifest.Input.xml
      index.ts
      SpendPlanGridApp.tsx
      types.ts
      css/SpendPlanGrid.css
    package.json
    tsconfig.json
```
