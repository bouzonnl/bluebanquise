# ha_engine demo

A step-by-step demonstration, on a live HA cluster, of what the
`bluebanquise.infrastructure.ha_engine` role gives to service roles:

| Feature | Step |
|---|---|
| A role declares its HA resources and deploys them with a task that includes `ha_engine` | 2 |
| A role restarts its service with the generic handler `Restart service <unit>` | 5, 6, 7 |
| Several roles extend the same pacemaker group | 3 |
| `after` of a group entry: precondition and position in the group | 1, 3 |
| Constraints between groups (`order`, `colocations`, `locations`) | 4 |
| `after` and `start_after` chain the restarts of services | 5, 6, 7 |

Each step is a playbook. Each one prints what it did and checks the
result against what it should show; the restart steps report which
services were restarted and which were not.

## The demo services

Five demo roles, under `roles/`, deploy five dummy services
(`hae-demo-*.service`, a `sleep infinity`). Each one is shaped like an
HA-aware SMC role (such as `smc.core.ds389`):

```
roles/ha_engine_demo_<name>/
├── defaults/main/ha.yml   # ha_engine_demo_<name>_ha: the pacemaker declaration of the role
├── defaults/main/main.yml # ha_engine_demo_<name>_revision: its configuration
└── tasks/main.yml         # 1. import ha_engine tasks_from: handlers  (generic restart handler)
                           # 2. install the unit
                           # 3. include ha_engine                       (register the resources)
                           # 4. write the configuration, notify: Restart service hae-demo-<name>
```

Together they build this cluster configuration:

```
                      hae-demo-backend (group, start order left to right)
  ┌──────────────┬────────────────────────┬─────────────────────┬────────────────────────┐
  │ vip-hae-demo │ service-hae-demo-proxy │ service-hae-demo-db │ service-hae-demo-cache │
  └──────────────┴────────────────────────┴─────────────────────┴────────────────────────┘
   ha_engine_demo_backend  ha_engine_demo_proxy          ha_engine_demo_backend      ha_engine_demo_cache
   (creates group)   after: [vip-hae-demo]                         after: [vip-hae-demo,
                                                                           service-hae-demo-db]
          │                                          │
          │ start_after, Mandatory                   │ start_after, Optional
          ▼                                          ▼
  hae-demo-frontend (ha_engine_demo_web)  ◄── -INFINITY ── hae-demo-report (ha_engine_demo_report)
  service-hae-demo-web                colocation     service-hae-demo-report
  prefers the 2nd HA node                            never on the node of the frontend
```

`vip-hae-demo` is an `ocf:heartbeat:Dummy` resource that stands for the
virtual IP of a real service.

## Prerequisites

- A running HA cluster of at least 2 nodes, in the inventory group
  `ha_management`, after the HA bootstrap.
- The `bluebanquise.infrastructure` collection, with the `ha_engine` role.
- Pacemaker node names equal to the inventory host names (otherwise set
  `ha_engine_demo_web_preferred_node`).
- `resource-stickiness` greater than 0 in the resource defaults (pcs sets
  it to 1 on RHEL 9 and later; the playbooks warn otherwise). Without it,
  pacemaker can move a resource while another one restarts, and the
  restart steps report it as restarted.

The demo only creates `hae-demo-*` resources, units and files, and
`99-cleanup.yml` removes them all.

## Run it

The `demo` directory is not part of the built collection: copy it to the
management node, then run each step from the directory of the inventory
(`/etc/bluebanquise` on SMC):

```bash
cd /etc/bluebanquise
ansible-playbook /path/to/demo/01-after-precondition.yml
ansible-playbook /path/to/demo/02-create-group.yml
...
ansible-playbook /path/to/demo/99-cleanup.yml
```

`all.yml` runs steps 1 to 7 in a row, and `status.yml` shows the demo at
any time, as a schema drawn from the live cluster (steps 2, 3 and 4 print
it too):

```
┌─ hae-demo-backend ───────────────────────────────────────────────────────┐
│ 1 vip-hae-demo            ● mgt1                  ha_engine_demo_backend │
│ 2 service-hae-demo-proxy  ● mgt1  since 14:49:12  ha_engine_demo_proxy   │
│ 3 service-hae-demo-db     ● mgt1  since 14:52:40  ha_engine_demo_backend │
│ 4 service-hae-demo-cache  ● mgt1  since 14:52:41  ha_engine_demo_cache   │
└───┬───────────────────────────────────────────┬──────────────────────────┘
    │ start_after                               ┆ start_after
    │ Mandatory                                 ┆ Optional
    ▼                                           ▼
┌─ hae-demo-frontend ─────┐                 ┌─ hae-demo-report ───────┐
│ service-hae-demo-web    │◄── -INFINITY ───│ service-hae-demo-report │
│ ● mgt2  since 14:52:43  │  colocation     │ ● mgt1  since 14:49:20  │
│ ha_engine_demo_web      │                 │ ha_engine_demo_report   │
└─────────────────────────┘                 └─────────────────────────┘
  prefers mgt2 (100)                          never with hae-demo-frontend
```

The members are listed in the start order of their group, with the node
pacemaker runs them on (`crm_resource --locate`) and the start time of
their unit (systemd): after a restart step, the restarted services show a
new start time. The orders, colocation and location come from the CIB: a
constraint not created yet is not drawn. The schema is a multi-line
message: it needs a YAML output, as set by the `ansible.cfg` of
BlueBanquise (`stdout_callback = yaml`), or
`ANSIBLE_CALLBACK_RESULT_FORMAT=yaml`.

The playbooks set `bb_start_services: false` and
`bb_ha_start_services: true`, as the HA playbook does after the HA
bootstrap: `ha_engine` registers the resources, and the generic handler
restarts services through pacemaker, never through systemd.

## Steps

### 1. `after` is a precondition — `01-after-precondition.yml`

`ha_engine_demo_cache` joins the group of `ha_engine_demo_backend`, after
`service-hae-demo-db`. Run alone, on a cluster where `ha_engine_demo_backend`
has not run yet, `ha_engine` stops it before creating anything:

```
ha module ha_engine_demo_cache requires vip-hae-demo, service-hae-demo-db registered in
group 'hae-demo-backend' before it can deploy (...). Run the owner role first.
```

A role that extends the group of another role cannot run before it, and
the message tells which role is missing.

### 2. A role creates its group — `02-create-group.yml`

`ha_engine_demo_backend` declares its group in `defaults/main/ha.yml`:

```yaml
ha_engine_demo_backend_ha:
  - group: hae-demo-backend
    resources: "{{ ha_engine_demo_backend_ha_resources }}"

ha_engine_demo_backend_ha_resources:
  - id: vip-hae-demo
    type: Dummy
  - id: service-hae-demo-db
    type: systemd:hae-demo-db
```

and registers it from `tasks/main.yml`, without any `when`:

```yaml
- name: Include_role █ Register the resources of ha_engine_demo_backend in HA
  ansible.builtin.include_role:
    name: bluebanquise.infrastructure.ha_engine
  vars:
    ha_engine_declaration: "{{ ha_engine_demo_backend_ha }}"
    ha_engine_owner: ha_engine_demo_backend
```

`ha_engine` creates the group on the cluster writer (first host of
`ha_management`) and waits until its members are started. Nothing is added
to `ha_resources.yml`. Run the step again: the cluster does not change.

### 3. Several roles extend the same group — `03-extend-group.yml`

`ha_engine_demo_cache` and `ha_engine_demo_proxy` add their resource to
`hae-demo-backend`. Each one is inserted right after the last resource of
its `after` list:

| Role | `after` | Position |
|---|---|---|
| `ha_engine_demo_cache` | `[vip-hae-demo, service-hae-demo-db]` | after the database: the cache needs it |
| `ha_engine_demo_proxy` | `[vip-hae-demo]` | after the virtual IP, before the database: the proxy only needs the IP |

Result, whatever the order the two roles run in:

```
hae-demo-backend: vip-hae-demo -> service-hae-demo-proxy -> service-hae-demo-db -> service-hae-demo-cache
```

The position is the start order of the group, and it decides what a
restart restarts (steps 5 and 6).

### 4. Constraints between groups — `04-constraints.yml`

`ha_engine_demo_web` and `ha_engine_demo_report` create their own group, and declare
the constraints on it, next to their resources:

```yaml
ha_engine_demo_web_ha:
  - group: hae-demo-frontend
    resources: "{{ ha_engine_demo_web_ha_resources }}"
    order:
      - start_after: hae-demo-backend        # kind: Mandatory (default)
    locations:
      - type: prefers
        nodes: ["{{ ha_engine_demo_web_preferred_node }}"]
        score: 100

ha_engine_demo_report_ha:
  - group: hae-demo-report
    resources: "{{ ha_engine_demo_report_ha_resources }}"
    order:
      - start_after: hae-demo-backend
        kind: Optional
    colocations:
      - with: hae-demo-frontend
        score: -INFINITY
```

The frontend runs on its preferred node and the report on another node.
The two orders place nothing, but they decide whether a restart of the
backend restarts the group (steps 5 and 6). A constraint can only refer
to a resource that exists: `ha_engine_demo_web` runs before `ha_engine_demo_report`.

### 5, 6, 7. Restarts with the generic handler

Each restart step runs a role again with a new configuration revision.
Its configuration file changes and notifies the generic handler of
`ha_engine`, loaded by the role:

```yaml
- name: Import_role █ Load the generic restart handler of hae-demo-db
  ansible.builtin.import_role:
    name: bluebanquise.infrastructure.ha_engine
    tasks_from: handlers
  vars:
    ha_engine_restart_services:
      - hae-demo-db
...
- name: Copy █ Generate the hae-demo-db configuration
  ansible.builtin.copy: ...
  notify: Restart service hae-demo-db
```

In HA, the handler runs `pcs resource restart <resource>`, once for the
cluster, and pacemaker restarts what depends on the resource: the members
after it in its group (the position set by `after`), and the groups that
`start_after` its group with a `Mandatory` order.

| Step | Restarted by the handler | Also restarted by pacemaker | Not restarted |
|---|---|---|---|
| 5 `05-restart-db.yml` | db | cache (after db), web (Mandatory) | vip, proxy (before db), report (Optional) |
| 6 `06-restart-proxy.yml` | proxy | db, cache (after proxy), web (Mandatory) | vip, report (Optional) |
| 7 `07-restart-web.yml` | web | nothing starts after the frontend | everything else |

The step compares the start time and node of every demo service before
and after, prints the schema with the restarted services marked, and
checks them against this table. Step 5 shows:

```
Last restart step: Step 5 | Restart hae-demo-db with the generic handler (2026-12-10 14:52:44)
  restarted: hae-demo-cache, hae-demo-db, hae-demo-web

┌─ hae-demo-backend ────────────────────────────────────────────────────────────────────┐
│ 1 vip-hae-demo            ● mgt1                               ha_engine_demo_backend │
│ 2 service-hae-demo-proxy  ● mgt1  since 14:49:12               ha_engine_demo_proxy   │
│ 3 service-hae-demo-db     ● mgt1  since 14:52:40  ↻ handler    ha_engine_demo_backend │
│ 4 service-hae-demo-cache  ● mgt1  since 14:52:41  ↻ pacemaker  ha_engine_demo_cache   │
└───┬───────────────────────────────────────────────────────┬───────────────────────────┘
    │ start_after                                           ┆ start_after
    │ Mandatory                                             ┆ Optional
    ▼                                                       ▼
┌─ hae-demo-frontend ─────────────────┐                 ┌─ hae-demo-report ───────┐
│ service-hae-demo-web                │◄── -INFINITY ───│ service-hae-demo-report │
│ ● mgt2  since 14:52:43  ↻ pacemaker │  colocation     │ ● mgt1  since 14:49:20  │
│ ha_engine_demo_web                  │                 │ ha_engine_demo_report   │
└─────────────────────────────────────┘                 └─────────────────────────┘
  prefers mgt2 (100)                                      never with hae-demo-frontend
```

`↻ handler` is the service the generic handler of the role restarted,
`↻ pacemaker` the services pacemaker restarted with it. The step saves
this result in `/etc/hae-demo/last-restart.json` on the first HA node,
and `status.yml` marks the same services afterwards, as long as they run
from that restart: a service restarted again since, by anything, loses
its mark.

Running step 2, 3 or 4 again after a restart step writes the initial
configuration back, so the handler restarts that service again.

## Cleanup — `99-cleanup.yml`

Deletes the `hae-demo-*` groups (pacemaker deletes their resources and
constraints with them), the units and `/etc/hae-demo`. Run it before
step 1 to start the demo again.
