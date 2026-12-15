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
| With HA off, the same roles work unchanged: `ha_engine` registers nothing, the handler restarts with systemd, and nothing chains the restarts | 10, 11 |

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
                           # 5. HA off: start and enable the service   (bb_start_services: true)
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
  `ha_management`, after the HA bootstrap. Steps 10 and 11 (HA off) run
  without it, on any node.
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
ansible-playbook /path/to/demo/07-restart-web.yml
ansible-playbook /path/to/demo/99-cleanup.yml        # before the HA off steps
ansible-playbook /path/to/demo/10-no-ha-deploy.yml
ansible-playbook /path/to/demo/11-no-ha-restart-db.yml
ansible-playbook /path/to/demo/99-cleanup.yml
```

`all.yml` runs steps 1 to 7 in a row, and `status.yml` shows the demo at
any time, in the mode it runs in. With HA (steps 1 to 7), it draws a
schema from the live cluster (steps 2, 3 and 4 print it too):

```
━━━ ha_engine demo ┃ Status | ha_engine demo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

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

Pacemaker constraints of the demo (from the CIB, as pcs commands):
  pcs constraint order start hae-demo-backend then start hae-demo-frontend kind=Mandatory   id=order-hae-demo-backend-hae-demo-frontend-mandatory
  pcs constraint order start hae-demo-backend then start hae-demo-report kind=Optional      id=order-hae-demo-backend-hae-demo-report-Optional
  pcs constraint colocation add hae-demo-report with hae-demo-frontend -INFINITY            id=colocation-hae-demo-report-hae-demo-frontend--INFINITY
  pcs constraint location hae-demo-frontend prefers mgt2=100                                id=location-hae-demo-frontend-mgt2-100

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

The members are listed in the start order of their group, with the node
pacemaker runs them on (`crm_resource --locate`) and the start time of
their unit (systemd): after a restart step, the restarted services show a
new start time. The orders, colocation and location come from the CIB: a
constraint not created yet is not drawn. Under the schema, every
constraint of the CIB that involves a `hae-demo` resource is listed as
the `pcs constraint` command that would create it, with its id: what
`ha_engine` generated from the `constraints` of the groups (step 4).

The callback in `callback_plugins/` frames each schema between a banner
`━━━ ha_engine demo ┃ <play> ━━━` and a closing rule, with blank lines
around, so that it stands out from the task lines of Ansible. It also
prints the schema in color, in a
terminal: the restarted services, their `↻` mark and the Mandatory order
that carried a restart in bold vermilion, `●` running in green, what is
stopped or not created and the Optional order in grey, the colocation in
yellow (`-INFINITY` in the constraint list too), the constraint ids in
grey. Ansible loads it from the directory of the playbooks, with nothing
to enable: copy `callback_plugins/` with them. It follows the color
setting of Ansible (no colors when the output is not a terminal, or with
`ANSIBLE_NOCOLOR=1` or `NO_COLOR=1`). Without it, the playbooks print the
same schema without colors nor banner, as a multi-line message: this needs a YAML
output, as set by the `ansible.cfg` of BlueBanquise
(`stdout_callback = yaml`), or `ANSIBLE_CALLBACK_RESULT_FORMAT=yaml`.

Steps 1 to 7 set `bb_start_services: false` and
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
this result in `/etc/hae-demo/last-restart.json` on the first node,
and `status.yml` marks the same services afterwards, as long as they run
from that restart: a service restarted again since, by anything, loses
its mark.

Running step 2, 3 or 4 again after a restart step writes the initial
configuration back, so the handler restarts that service again.

## HA off

Steps 10 and 11 run the same five roles, with no change to their code,
as on a cluster without HA: `bb_ha_start_services: false`,
`bb_start_services: true`. They run on the first node of
`ha_management` only (`mgt1`), as one node of a cluster without HA. For
other nodes, pass `-e ha_engine_demo_hosts=<group or hosts>` to them; with
several, each node runs every service. `status.yml` and `99-cleanup.yml`
run on every HA node, which covers `mgt1`; pass them the same
`ha_engine_demo_hosts` if the HA off steps ran elsewhere.

Pacemaker and systemd must not both run the demo: the HA off steps refuse
to run while pacemaker holds `hae-demo-*` resources, and the HA steps
refuse to run while the units are enabled in systemd. Run
`99-cleanup.yml` between the two.

### 10. The same roles without HA — `10-no-ha-deploy.yml`

The five roles run, `ha_engine_demo_cache` first:

- `ha_engine` registers nothing: pacemaker holds no `hae-demo-*` resource
  afterwards, and the step checks it;
- `after` is not checked: the cache role runs before the owner of its
  group, which step 1 refused, since there is no group to join;
- each role starts and enables its own service with systemd, as SMC roles
  do when `bb_start_services` is true.

### 11. The handler restarts with systemd — `11-no-ha-restart-db.yml`

As in step 5, `ha_engine_demo_backend` runs again with a new configuration
revision, and its changed file notifies the same generic handler,
`Restart service hae-demo-db`. With HA off, the handler runs
`systemctl restart hae-demo-db` on the node, and nothing else restarts:

| Step | Restarted |
|---|---|
| 5 (HA) | db, by `pcs resource restart` once for the cluster; cache (after db) and web (Mandatory) by pacemaker |
| 11 (HA off) | db, by `systemctl restart` on the node; nothing else: no group, no order |

`status.yml` shows the systemd view in this mode:

```
HA off: systemd runs the demo services on mgt1
pacemaker: no hae-demo resource, ha_engine registered nothing

Last restart step: Step 11 | HA off - restart hae-demo-db with the generic handler (2026-12-11 10:28:52)
  restarted: hae-demo-db

┌─ systemd ─────────────────────────────────────┐
│ unit              mgt1                        │
│ hae-demo-db       ● since 10:28:50  ↻ handler │
│ hae-demo-cache    ● since 10:21:12            │
│ hae-demo-proxy    ● since 10:21:12            │
│ hae-demo-web      ● since 10:21:13            │
│ hae-demo-report   ● since 10:21:13            │
└───────────────────────────────────────────────┘
```

`status.yml` picks the view from the cluster: the schema when pacemaker
holds the demo groups, or when nothing runs the demo yet; the systemd view
when the demo units are enabled in systemd (only the HA off steps enable
them), or when pacemaker is not running.

## Cleanup — `99-cleanup.yml`

Deletes the `hae-demo-*` groups (pacemaker deletes their resources and
constraints with them), stops and disables the units, then removes them
and `/etc/hae-demo`. Works in both modes, and without pacemaker. Run it
before step 1 to start the demo again, and between steps 7 and 10.
