// ha_engine demo deck: the demo map of the schema page, one slide per step,
// with a step bar whose buttons jump to the slide of each step.
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const THEME = {
  name: "ha_engine demo",
  headFontFace: "Arial",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "121212", lt1: "FFFFFF", dk2: "2B2522", lt2: "F5F3F1",
    accent1: "FF4A1C", // vermilion: restarts and refusals
    accent2: "6A6560", // muted text
    accent3: "DEDAD6", // lines
    accent4: "170B06", // text on vermilion
    accent5: "C9C4BF", // text of what a step has not created yet
    accent6: "ECE9E6", // lines of what a step has not created yet
    hlink: "FF4A1C", folHlink: "6A6560",
  },
};
const MONO = "Courier New";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.title = "ha_engine demo";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const S = pres.shapes;

// ---------------------------------------------------------------- layouts
pres.defineSlideMaster({
  title: "Dark",
  background: { color: C.text1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.6, w: 12.1, h: 1.2,
        fontSize: 54, bold: true, color: C.background1, fontFace: THEME.headFontFace, valign: "top", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 1.85, w: 12.1, h: 0.6,
        fontSize: 20, color: C.accent5, valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Step",
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "file", type: "body", x: 0.5, y: 0.92, w: 8, h: 0.28,
        fontSize: 12, color: C.accent2, fontFace: MONO, valign: "middle", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 1.2, w: 12.33, h: 0.55,
        fontSize: 26, bold: true, color: C.text1, fontFace: THEME.headFontFace, valign: "middle", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Content",
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.45, w: 12.33, h: 0.75,
        fontSize: 34, bold: true, color: C.text1, fontFace: THEME.headFontFace, valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.3, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: C.accent2, align: "right" },
});

// ---------------------------------------------------------------- content
const NODES = {
  vip:    { x: 0.75, y: 2.6,  id: "vip-hae-demo",            t: "Dummy, stands for the VIP", o: "ha_engine_demo_backend" },
  proxy:  { x: 3.82, y: 2.6,  id: "service-hae-demo-proxy",  t: "systemd:hae-demo-proxy",    o: "ha_engine_demo_proxy" },
  db:     { x: 6.89, y: 2.6,  id: "service-hae-demo-db",     t: "systemd:hae-demo-db",       o: "ha_engine_demo_backend" },
  cache:  { x: 9.96, y: 2.6,  id: "service-hae-demo-cache",  t: "systemd:hae-demo-cache",    o: "ha_engine_demo_cache" },
  web:    { x: 0.75, y: 4.55, id: "service-hae-demo-web",    t: "systemd:hae-demo-web",      o: "ha_engine_demo_web", side: 1 },
  report: { x: 7.98, y: 4.55, id: "service-hae-demo-report", t: "systemd:hae-demo-report",   o: "ha_engine_demo_report", side: 1 },
};
const NW = 2.65, NH = 0.55;
const GROUPS = {
  gB: { x: 0.5,  y: 1.95, w: 12.33, h: 1.55, t: "hae-demo-backend" },
  gF: { x: 0.5,  y: 4.2,  w: 5.1,   h: 1.0,  t: "hae-demo-frontend" },
  gR: { x: 7.73, y: 4.2,  w: 5.1,   h: 1.0,  t: "hae-demo-report" },
};

const SNIP = {
  layout: `roles/ha_engine_demo_<name>/
├── defaults/main/ha.yml    # the pacemaker declaration
├── defaults/main/main.yml  # configuration revision
└── tasks/main.yml
    1. import ha_engine, tasks_from: handlers
    2. install the unit (sleep infinity)
    3. include ha_engine    -> registers the resources
    4. write the configuration
       -> notify: Restart service hae-demo-<name>`,
  cache: `# ha_engine_demo_cache/defaults/main/ha.yml
ha_engine_demo_cache_ha:
  - group: hae-demo-backend
    after: [vip-hae-demo, service-hae-demo-db]
    resources:
      - id: service-hae-demo-cache
        type: systemd:hae-demo-cache`,
  backend: `# defaults/main/ha.yml
ha_engine_demo_backend_ha:
  - group: hae-demo-backend
    resources:
      - {id: vip-hae-demo, type: Dummy}
      - {id: service-hae-demo-db, type: "systemd:hae-demo-db"}
# tasks/main.yml: no "when", ha_engine decides
- ansible.builtin.include_role:
    name: bluebanquise.infrastructure.ha_engine
  vars:
    ha_engine_declaration: "{{ ha_engine_demo_backend_ha }}"
    ha_engine_owner: ha_engine_demo_backend`,
  extend: `# ha_engine_demo_proxy: only needs the IP
- group: hae-demo-backend
  after: [vip-hae-demo]
  resources: [service-hae-demo-proxy]

# ha_engine_demo_cache: needs the database
- group: hae-demo-backend
  after: [vip-hae-demo, service-hae-demo-db]
  resources: [service-hae-demo-cache]`,
  cons: `# ha_engine_demo_web
- group: hae-demo-frontend
  order: [{start_after: hae-demo-backend}]    # Mandatory
  locations:
    - {type: prefers, nodes: [<node 2>], score: 100}
# ha_engine_demo_report
- group: hae-demo-report
  order: [{start_after: hae-demo-backend, kind: Optional}]
  colocations:
    - {with: hae-demo-frontend, score: -INFINITY}`,
  handler: (role, u) => `# tasks/main.yml of ${role}
- ansible.builtin.import_role:
    name: bluebanquise.infrastructure.ha_engine
    tasks_from: handlers          # the generic handler
  vars:
    ha_engine_restart_services: [hae-demo-${u}]

- ansible.builtin.copy: ...       # new configuration revision
  notify: Restart service hae-demo-${u}

# In HA, it runs once for the cluster:
#   pcs resource restart service-hae-demo-${u}`,
};

const STEPS = [
  { b: "All", s: "Overview", file: "all.yml runs steps 1 to 7", base: "all",
    head: "Five roles, three groups, one restart chain",
    notes: ["Five roles, one pattern: each declares its resources in defaults/main/ha.yml and registers them by including ha_engine from tasks/main.yml. No resource goes into ha_resources.yml.",
            "All playbooks run like the HA playbook after the HA bootstrap: bb_ha_start_services: true, bb_start_services: false. Pacemaker owns the services."],
    exp: "Run the steps in order. status.yml draws this schema from the live cluster at any time.", code: SNIP.layout },
  { b: "1", s: "after", file: "01-after-precondition.yml", st: { cache: "ref", aC: "ref" },
    head: "A role cannot join a group before the role that owns it",
    notes: ["ha_engine_demo_cache asks to join hae-demo-backend after vip-hae-demo and service-hae-demo-db. The group does not exist yet.",
            "ha_engine checks the members already in the group, stops before creating anything, and names the role to run first. The step runs on the cluster writer only and rescues the failure."],
    exp: "Fails on purpose: “… requires vip-hae-demo, service-hae-demo-db registered in group 'hae-demo-backend' … Run the owner role first.” Nothing is created.", code: SNIP.cache },
  { b: "2", s: "Create", file: "02-create-group.yml", st: { gB: "new", vip: "new", db: "new", e0: "on" },
    head: "A role declares its resources and deploys them with ha_engine",
    notes: ["ha_engine_demo_backend declares the group and its two members, then includes ha_engine without any when.",
            "ha_engine registers only on the first host of ha_management, creates the members in declared order and waits until they are Started."],
    exp: "hae-demo-backend: vip-hae-demo → service-hae-demo-db. Running the step again changes nothing in the cluster.", code: SNIP.backend },
  { b: "3", s: "Extend", file: "03-extend-group.yml",
    st: { gB: "on", vip: "on", db: "on", proxy: "new", cache: "new", aP: "on", aC: "on", e1: "on", e2: "on", e3: "on" },
    head: "Two more roles extend a group they do not own",
    notes: ["Each new member lands right after the last resource of its after list: the proxy only needs the IP, the cache needs the database.",
            "The result does not depend on which role runs first. The position is the start order, so it is also the restart chain of steps 5 and 6."],
    exp: "vip-hae-demo → service-hae-demo-proxy → service-hae-demo-db → service-hae-demo-cache, whatever the order the two roles run in.", code: SNIP.extend },
  { b: "4", s: "Constraints", file: "04-constraints.yml", base: "all", st: { gF: "new", gR: "new", web: "new", report: "new" },
    head: "Constraints between groups, declared next to the group",
    notes: ["The frontend starts after the backend with a Mandatory order and prefers node 2. The report starts after the backend with an Optional order and never runs on the node of the frontend.",
            "Orders place nothing: they decide what a restart of the backend reaches. A constraint can only name an existing group, so the web role runs before the report role."],
    exp: "hae-demo-web runs on node 2, hae-demo-report on the other node.", code: SNIP.cons },
  { b: "5", s: "Restart db", r: 1, file: "05-restart-db.yml", base: "all", handler: "db",
    st: { db: "hot", cache: "hot", web: "hot", e3: "hot", oM: "hot" },
    head: "A configuration change restarts the database, and what depends on it",
    notes: ["The role runs again with a new revision; the changed file notifies the generic handler. In HA it does not call systemd: it runs pcs resource restart service-hae-demo-db.",
            "Pacemaker restarts the members after the database in its group, and the group that starts after the backend with a Mandatory order."],
    rs: [["db", "handler"], ["cache", "after db"], ["web", "Mandatory"]],
    calm: [["vip", "before db"], ["proxy", "before db"], ["report", "Optional"]], code: SNIP.handler("ha_engine_demo_backend", "db") },
  { b: "6", s: "Restart proxy", r: 1, file: "06-restart-proxy.yml", base: "all", handler: "proxy",
    st: { proxy: "hot", db: "hot", cache: "hot", web: "hot", e2: "hot", e3: "hot", oM: "hot" },
    head: "The position set by after works both ways",
    notes: ["The proxy joined right after the virtual IP, before the database. Its restart carries through every member on its right, then to the frontend through the Mandatory order.",
            "The report starts after the backend too, but with an Optional order: it is not restarted."],
    rs: [["proxy", "handler"], ["db", "after proxy"], ["cache", "after proxy"], ["web", "Mandatory"]],
    calm: [["vip", "before proxy"], ["report", "Optional"]], code: SNIP.handler("ha_engine_demo_proxy", "proxy") },
  { b: "7", s: "Restart web", r: 1, file: "07-restart-web.yml", base: "all", handler: "web", st: { web: "hot" },
    head: "Restarts flow downstream only",
    notes: ["Nothing starts after the frontend, so only the web service restarts.",
            "The backend it starts after is untouched, and the report, kept away by the colocation, stays where it is."],
    rs: [["web", "handler"]], calm: [["vip", ""], ["proxy", ""], ["db", ""], ["cache", ""], ["report", ""]],
    code: SNIP.handler("ha_engine_demo_web", "web") },
];
const FIRST_STEP_SLIDE = 2; // slide number of STEPS[0]
const stOf = (step, k) => (step.st && step.st[k]) || (step.base === "all" && k !== "e0" ? "on" : "off");
const unit = (k) => (k === "vip" ? "vip-hae-demo" : "hae-demo-" + k);

// pptxgenjs writes a shape-level hyperlink (the whole shape is clickable)
// without its relationship: register it, as it does for text-level links.
function addLinked(slide, text, opts) {
  slide.addText(text, opts);
  const obj = slide._slideObjects[slide._slideObjects.length - 1];
  const link = obj.options.hyperlink;
  const rId = slide._rels.length + slide._relsChart.length + slide._relsMedia.length + 1;
  slide._rels.push({ type: "hyperlink", data: link.slide ? "slide" : "dummy", rId,
                     Target: link.slide ? String(link.slide) : link.url });
  link._rId = rId;
}

// ---------------------------------------------------------------- drawing
let seq = 0;
const nm = (s) => `${s}-${++seq}`;

function navBar(slide, cur) {
  const w = 1.42, gap = 0.1, y = 0.28, h = 0.55;
  STEPS.forEach((s, i) => {
    const on = i === cur;
    const fill = on ? (s.r ? C.accent1 : C.text1) : C.background1;
    const fg = on ? (s.r ? C.accent4 : C.background1) : C.text1;
    const border = on && s.r ? C.accent1 : C.text1;
    addLinked(slide, 
      [
        { text: s.b, options: { fontSize: 14, bold: true, fontFace: THEME.headFontFace, color: fg, breakLine: true } },
        { text: s.s, options: { fontSize: 10, color: fg } },
      ],
      { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.08, x: 0.5 + i * (w + gap), y, w, h,
        fill: { color: fill }, line: { color: border, width: 1.25 }, margin: [2, 8, 2, 8], valign: "middle",
        hyperlink: { slide: FIRST_STEP_SLIDE + i, tooltip: i ? `Step ${s.b}: ${s.s}` : "Overview" },
        objectName: nm(`Step button ${s.b}`) });
  });
}

function arrowLine(slide, x1, y1, x2, y2, st, opts = {}) {
  const hot = st === "hot" || st === "ref";
  const color = st === "off" ? C.accent6 : hot ? C.accent1 : C.text1;
  const width = st === "hot" ? 3 : hot ? 2 : 1.5;
  const flipH = x2 < x1, flipV = y2 < y1;
  slide.addShape(S.LINE, {
    x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.0001, h: Math.abs(y2 - y1) || 0.0001,
    flipH, flipV,
    line: { color, width, dashType: opts.dash || st === "ref" ? "dash" : "solid",
            endArrowType: opts.noArrow ? undefined : "triangle" },
    objectName: nm(opts.name || "Link"),
  });
}

function label(slide, text, x, y, w, st, opts = {}) {
  const hot = st === "hot" || st === "ref";
  slide.addText(text, {
    x, y, w, h: opts.h || 0.22, fontSize: opts.size || 10, margin: 0, isTextBox: true,
    color: st === "off" ? C.accent5 : hot ? C.accent1 : opts.color || C.text1,
    bold: !!(hot || opts.bold), align: opts.align || "left", valign: "middle",
    fill: opts.fill ? { color: opts.fill } : undefined,
    objectName: nm(opts.name || "Label"),
  });
}

// "after" bracket: from the top of the joining member, up, left, down into
// its anchor.
function afterBracket(slide, xFrom, xTo, st, text) {
  const yTop = 2.38, yBox = 2.6;
  const hot = st === "hot" || st === "ref";
  const color = st === "off" ? C.accent6 : hot ? C.accent1 : C.text1;
  const width = hot ? 2 : 1.25;
  const dash = st === "ref" ? "dash" : "solid";
  slide.addShape(S.LINE, { x: xFrom, y: yTop, w: 0.0001, h: yBox - yTop, line: { color, width, dashType: dash }, objectName: nm("after bracket") });
  slide.addShape(S.LINE, { x: xTo, y: yTop, w: xFrom - xTo, h: 0.0001, line: { color, width, dashType: dash }, objectName: nm("after bracket") });
  slide.addShape(S.LINE, { x: xTo, y: yTop, w: 0.0001, h: yBox - yTop - 0.02, line: { color, width, dashType: dash, endArrowType: "triangle" }, objectName: nm("after bracket") });
  label(slide, text, (xFrom + xTo) / 2 - 1.1, yTop - 0.27, 2.2, st, { align: "center", name: "after label" });
}

function badge(slide, x, y, text) {
  const w = 0.12 + text.length * 0.075;
  slide.addText(text, { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.11, x: x - w, y, w, h: 0.22,
    fill: { color: C.text1 }, line: { color: C.text1, width: 0.75 }, color: C.background1,
    fontSize: 9, bold: true, align: "center", valign: "middle", margin: 0, objectName: nm(`Badge ${text}`) });
}

function diagram(slide, step) {
  // Groups.
  for (const [k, g] of Object.entries(GROUPS)) {
    const s = stOf(step, k);
    slide.addShape(S.ROUNDED_RECTANGLE, { x: g.x, y: g.y, w: g.w, h: g.h, rectRadius: 0.1,
      fill: { color: s === "off" ? C.background1 : C.background2 },
      line: { color: s === "off" ? C.accent6 : C.text1, width: s === "new" ? 2.5 : 1 },
      objectName: nm(`Group ${g.t}`) });
    label(slide, g.t, g.x + 0.15, g.y + 0.06, 3, s, { size: 12, bold: true, h: 0.26, name: `Group label ${g.t}` });
  }
  // Start order inside the backend group. The links sit under the boxes.
  const yMid = NODES.vip.y + NH / 2;
  if (stOf(step, "e0") !== "off") arrowLine(slide, NODES.vip.x + NW, yMid, NODES.db.x - 0.02, yMid, "on", { name: "Order vip to db" });
  for (const [k, a, b] of [["e1", "vip", "proxy"], ["e2", "proxy", "db"], ["e3", "db", "cache"]]) {
    const s = stOf(step, k);
    if (s === "off" && stOf(step, "e0") !== "off") continue;
    arrowLine(slide, NODES[a].x + NW, yMid, NODES[b].x - 0.02, yMid, s, { name: `Order ${a} to ${b}` });
  }
  // Members.
  for (const [k, n] of Object.entries(NODES)) {
    const s = stOf(step, k);
    const hot = s === "hot";
    slide.addText(
      [
        { text: n.id, options: { fontSize: 11, bold: true, breakLine: true,
            color: s === "off" ? C.accent5 : hot ? C.accent4 : C.text1 } },
        { text: n.t, options: { fontSize: 10, color: s === "off" ? C.accent5 : hot ? C.accent4 : C.accent2 } },
      ],
      { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.06, x: n.x, y: n.y, w: NW, h: NH,
        fill: { color: hot ? C.accent1 : C.background1 },
        line: { color: s === "off" ? C.accent6 : hot || s === "ref" ? C.accent1 : C.text1,
                width: s === "new" ? 3 : s === "ref" ? 2 : 1.25, dashType: s === "ref" ? "dash" : "solid" },
        margin: [0, 8, 0, 8], valign: "middle", objectName: nm(`Resource ${n.id}`) });
    const own = s === "ref" ? "refused: db not in the group yet" : "by " + n.o;
    if (n.side) label(slide, own, n.x + NW + 0.15, n.y + 0.03, 2.0, s === "off" ? "off" : s === "ref" ? "ref" : "on", { color: C.accent2, name: "Owner" });
    else label(slide, own, n.x, n.y + NH + 0.04, NW, s === "off" ? "off" : s === "ref" ? "ref" : "on", { color: C.accent2, name: "Owner" });
    if (s === "new") badge(slide, n.x + NW - 0.06, n.y - 0.11, "new");
    if (step.handler === k) badge(slide, n.x + NW - 0.06, n.y - 0.11, "handler");
  }
  // after brackets.
  afterBracket(slide, NODES.proxy.x + 0.45, NODES.vip.x + NW - 0.75, stOf(step, "aP"), "after: [vip-hae-demo]");
  afterBracket(slide, NODES.cache.x + 0.45, NODES.db.x + NW - 0.75, stOf(step, "aC"), "after: [vip, db]");
  // Orders between the groups.
  const yA = GROUPS.gB.y + GROUPS.gB.h, yB = GROUPS.gF.y;
  const xM = NODES.web.x + NW / 2, xO = NODES.report.x + NW / 2;
  const sM = stOf(step, "oM"), sO = stOf(step, "oO");
  arrowLine(slide, xM, yA, xM, yB - 0.02, sM, { name: "Order backend then frontend" });
  label(slide, "start_after · Mandatory", xM + 0.15, yA + 0.2, 2.6, sM, { name: "Order label" });
  arrowLine(slide, xO, yA, xO, yB - 0.02, sO, { dash: true, name: "Order backend then report" });
  label(slide, "start_after · Optional", xO + 0.15, yA + 0.2, 2.6, sO, { name: "Order label" });
  // Colocation and location.
  const sC = stOf(step, "col");
  const xL = GROUPS.gF.x + GROUPS.gF.w, xR = GROUPS.gR.x, yC = 4.78;
  arrowLine(slide, xL, yC, xR, yC, sC, { noArrow: true, name: "Colocation" });
  arrowLine(slide, xL + 0.01, yC - 0.1, xL + 0.01, yC + 0.1, sC, { noArrow: true, name: "Colocation end" });
  arrowLine(slide, xR - 0.01, yC - 0.1, xR - 0.01, yC + 0.1, sC, { noArrow: true, name: "Colocation end" });
  label(slide, "-INFINITY", xL, yC - 0.3, xR - xL, sC, { align: "center", bold: true, name: "Colocation score" });
  label(slide, "colocation", xL, yC + 0.08, xR - xL, sC, { align: "center", color: C.accent2, name: "Colocation label" });
  const sF = stOf(step, "gF") === "off" ? "off" : "on", sR = stOf(step, "gR") === "off" ? "off" : "on";
  label(slide, "prefers node 2 (location)", NODES.web.x + NW + 0.15, NODES.web.y + 0.28, 2.0, sF, { color: C.accent2, name: "Location" });
  label(slide, "never with the frontend", NODES.report.x + NW + 0.15, NODES.report.y + 0.28, 2.0, sR, { color: C.accent2, name: "Anti-colocation" });
}

function chips(slide, items, x, y, w, hot) {
  let cx = x, cy = y;
  for (const [k, why] of items) {
    const text = unit(k) + (why ? " · " + why : "");
    const cw = 0.3 + text.length * 0.082;
    if (cx + cw > x + w) { cx = x; cy += 0.38; }
    slide.addText(text, { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.15, x: cx, y: cy, w: cw, h: 0.3,
      fill: { color: hot ? C.accent1 : C.background1 }, line: { color: hot ? C.accent1 : C.accent3, width: 1.25 },
      color: hot ? C.accent4 : C.accent2, bold: hot, fontSize: 12, align: "center", valign: "middle", margin: 0,
      objectName: nm(hot ? "Restarted" : "Not restarted") });
    cx += cw + 0.1;
  }
  return cy + 0.3;
}

function panel(slide, step) {
  const x = 0.5, y = 5.42, w = 5.9;
  if (step.rs) {
    label(slide, "Restarted", x, y, w, "on", { size: 12, bold: true, h: 0.26, name: "Panel label" });
    const yEnd = chips(slide, step.rs, x, y + 0.3, w, true);
    label(slide, "Not restarted", x, yEnd + 0.12, w, "on", { size: 12, bold: true, h: 0.26, name: "Panel label" });
    chips(slide, step.calm, x, yEnd + 0.42, w, false);
  } else {
    label(slide, "Expected", x, y, w, "on", { size: 12, bold: true, h: 0.26, name: "Panel label" });
    slide.addText(step.exp, { x, y: y + 0.3, w, h: 1.4, fontSize: 14, color: C.text1, valign: "top", margin: 0,
      isTextBox: true, objectName: nm("Expected") });
  }
  slide.addText(step.code, { x: 6.75, y: 5.3, w: 6.08, h: 1.95, fontFace: MONO, fontSize: 10, lineSpacing: 11.5,
    color: C.text1, fill: { color: C.background2 }, line: { color: C.accent3, width: 0.75 },
    valign: "middle", margin: [4, 10, 4, 10], isTextBox: true, objectName: nm("YAML excerpt") });
}

// ---------------------------------------------------------------- slides
// 1. Title.
pres.addSection({ title: "Introduction" });
{
  const slide = pres.addSlide({ masterName: "Dark", sectionTitle: "Introduction" });
  slide.addText("ha_engine demo", { placeholder: "title" });
  slide.addText("Service roles declare their own HA resources, and ha_engine does the rest", { placeholder: "body" });
  const FEATURES = [
    ["A role defines its HA resources and deploys them with a task that includes ha_engine", "Step 2", 2],
    ["Several roles extend the same pacemaker group", "Step 3", 3],
    ["after: a precondition, then the position in the group", "Steps 1, 3", 1],
    ["Constraints between groups: order, colocation, location", "Step 4", 4],
    ["A role restarts its service with the generic handler of ha_engine", "Steps 5, 6, 7", 5],
    ["after and start_after chain the restarts of services", "Steps 5, 6, 7", 5],
  ];
  const cw = 3.85, ch = 1.55, gx = 0.28, gy = 0.28, x0 = 0.6, y0 = 3.05;
  FEATURES.forEach(([t, steps, go], i) => {
    const x = x0 + (i % 3) * (cw + gx), y = y0 + Math.floor(i / 3) * (ch + gy);
    addLinked(slide, 
      [
        { text: steps, options: { fontSize: 14, bold: true, color: C.accent1, breakLine: true, paraSpaceAfter: 6 } },
        { text: t, options: { fontSize: 16, color: C.background1 } },
      ],
      { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.1, x, y, w: cw, h: ch, fill: { color: C.text2 },
        line: { color: C.text2, width: 0.75 }, valign: "top", margin: [12, 14, 12, 14],
        hyperlink: { slide: FIRST_STEP_SLIDE + go, tooltip: `Go to step ${go}` }, objectName: nm("Feature") });
  });
  slide.addText("Click a card to jump to its step. Each step slide has the step bar at the top.", {
    x: 0.6, y: 6.75, w: 12.1, h: 0.3, fontSize: 12, color: C.accent5, margin: 0, isTextBox: true, objectName: nm("Hint") });
  slide.addNotes("The demo is a set of playbooks, one per step, in collections/infrastructure/roles/ha_engine/demo of the BlueBanquise repository. Five demo roles, shaped like the HA-aware SMC roles such as smc.core.ds389, build three pacemaker groups.");
}

// 2-9. Overview and steps.
STEPS.forEach((step, i) => {
  if (i === 1) pres.addSection({ title: "Steps" });
  const sectionTitle = i === 0 ? "Introduction" : "Steps";
  const slide = pres.addSlide({ masterName: "Step", sectionTitle });
  navBar(slide, i);
  slide.addText(step.file, { placeholder: "file" });
  slide.addText(step.head, { placeholder: "title" });
  diagram(slide, step);
  panel(slide, step);
  const run = i === 0 ? "ansible-playbook all.yml (from /etc/bluebanquise)" : `ansible-playbook ${step.file} (from /etc/bluebanquise)`;
  slide.addNotes([...step.notes, "", "Run: " + run].join("\n"));
});

// 10. Roles.
pres.addSection({ title: "Reference" });
{
  const slide = pres.addSlide({ masterName: "Content", sectionTitle: "Reference" });
  slide.addText("Each role declares its own slice", { placeholder: "title" });
  const hdr = ["Role", "Group", "Joins after", "Constraints", "Unit"].map((t) => ({
    text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 } } }));
  const code = (t) => ({ text: t, options: { fontFace: MONO, fontSize: 12 } });
  const rows = [
    [code("ha_engine_demo_backend"), "creates hae-demo-backend", "", "", "hae-demo-db (and a Dummy for the VIP)"],
    [code("ha_engine_demo_proxy"), "joins hae-demo-backend", "vip-hae-demo", "", "hae-demo-proxy"],
    [code("ha_engine_demo_cache"), "joins hae-demo-backend", "vip-hae-demo, service-hae-demo-db", "", "hae-demo-cache"],
    [code("ha_engine_demo_web"), "creates hae-demo-frontend", "", "start after backend, Mandatory; prefers node 2", "hae-demo-web"],
    [code("ha_engine_demo_report"), "creates hae-demo-report", "", "start after backend, Optional; never with the frontend", "hae-demo-report"],
  ];
  slide.addTable([hdr, ...rows], {
    x: 0.5, y: 1.5, w: 12.33, colW: [2.6, 2.4, 2.35, 3.03, 1.95], fontSize: 14, color: C.text1,
    border: { type: "solid", pt: 0.75, color: C.accent3 }, valign: "middle", margin: [6, 8, 6, 8],
    rowH: 0.62, objectName: nm("Roles table") });
  slide.addText(
    [
      { text: "Every role has the same layout: ", options: { bold: true } },
      { text: "defaults/main/ha.yml holds the declaration; tasks/main.yml loads the generic handler, installs its unit, includes ha_engine and writes its configuration with notify: Restart service <unit>." },
    ],
    { x: 0.5, y: 5.6, w: 12.33, h: 0.9, fontSize: 14, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: nm("Layout note") });
  slide.addNotes("The resources never go into ha_resources.yml: each role owns its slice of the cluster configuration.");
}

// 11. Run it.
{
  const slide = pres.addSlide({ masterName: "Dark", sectionTitle: "Reference" });
  slide.addText("Run it", { placeholder: "title" });
  slide.addText("A running HA cluster of at least 2 nodes in ha_management, after the HA bootstrap", { placeholder: "body" });
  slide.addText(
    `cd /etc/bluebanquise
ansible-playbook <demo>/01-after-precondition.yml   # ... to 07-restart-web.yml
ansible-playbook <demo>/all.yml                      # steps 1 to 7 in a row
ansible-playbook <demo>/status.yml                   # the schema, from the cluster
ansible-playbook <demo>/99-cleanup.yml               # removes everything`,
    { x: 0.6, y: 2.9, w: 12.1, h: 2.0, fontFace: MONO, fontSize: 14, lineSpacing: 20, color: C.background1,
      fill: { color: C.text2 }, line: { color: C.text2, width: 0.75 }, valign: "middle", margin: [8, 16, 8, 16],
      isTextBox: true, objectName: nm("Commands") });
  slide.addText(
    [
      { text: "Interactive version of the map: ", options: { color: C.accent5 } },
      { text: "schema.html", options: { color: C.accent1, bold: true, hyperlink: { url: "schema.html", tooltip: "Open the demo map in the browser" } } },
      { text: " (next to this file; add #step-5 to open a step)", options: { color: C.accent5 } },
    ],
    { x: 0.6, y: 5.4, w: 12.1, h: 0.4, fontSize: 16, margin: 0, isTextBox: true, objectName: nm("Map link") });
  addLinked(slide, "Overview", { shape: S.ROUNDED_RECTANGLE, rectRadius: 0.08, x: 0.6, y: 6.3, w: 1.8, h: 0.5,
    fill: { color: C.text1 }, line: { color: C.background1, width: 1.25 }, color: C.background1, fontSize: 14, bold: true,
    align: "center", valign: "middle", hyperlink: { slide: FIRST_STEP_SLIDE, tooltip: "Back to the overview" }, objectName: nm("Back") });
  slide.addNotes("<demo> is the directory of the demo copied to the management node. The playbooks set bb_start_services: false and bb_ha_start_services: true, as the HA playbook does after the HA bootstrap.");
}

(async () => {
  const out = process.argv[2] || "ha_engine-demo.pptx";
  await pres.writeFile({ fileName: out });
  await applyTheme(out, THEME);
  console.log("wrote", out);
})();
