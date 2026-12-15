"""Print the screens of the ha_engine demo in color.

The demo tasks (tasks_from: show and show_no_ha of ha_engine_demo_tools)
render a screen as plain text and keep it in the fact
ha_engine_demo_tools_screen: {title, text, hot, chain}. This callback
prints it between a banner with its title and a closing rule, with colors:

    restarted services and their mark ↻   bold vermilion
    ● running                            green
    ○ stopped, (not created)             grey
    -INFINITY colocation                 yellow
    Optional order                       grey
    the Mandatory order that carried
    the restart (chain: true)            bold vermilion

Ansible loads it from the callback_plugins directory next to the demo
playbooks, with nothing to enable. It follows the color setting of Ansible:
no colors when the output is not a terminal, or with ANSIBLE_NOCOLOR or
NO_COLOR.

When it is loaded, it sets HA_ENGINE_DEMO_COLOR=1 in the environment of
ansible-playbook: the demo tasks then skip their plain debug output of the
same screen, used when the callback is missing.
"""

import os
import re

from ansible.plugins.callback import CallbackBase
from ansible.utils import color as ansible_color

DOCUMENTATION = """
    name: ha_engine_demo
    type: notification
    short_description: Print the screens of the ha_engine demo in color
    description:
      - Prints the fact ha_engine_demo_tools_screen set by the ha_engine demo, in color.
"""

FACT = "ha_engine_demo_tools_screen"

HOT = "1;38;5;202"  # bold vermilion
OK = "32"  # green
OFF = "90"  # grey
COLOC = "33"  # yellow
BOLD = "1"

# Order matters: the first alternative that matches at a position wins.
TOKENS = re.compile(
    r"(?P<mark>↻ (?:handler|pacemaker|restarted))"
    r"|(?P<warn>pacemaker: holds hae-demo resources!.*$)"
    r"|(?P<unit>\b(?:service-)?(?P<name>hae-demo-[a-z]+)\b)"
    r"|(?P<on>●)"
    r"|(?P<off>○ stopped|○|\(not created\)|\(no order between the groups\))"
    r"|(?P<coloc>-INFINITY)"
    r"|(?P<optional>┆|Optional)"
    r"|(?P<title>Last restart step:|Pacemaker constraints of the demo)",
    re.MULTILINE,
)

# Group title in the top border of a box: "┌─ hae-demo-backend ─...".
TITLE = re.compile(r"(┌─ )(\S+)")

# Constraints listed under the schema: "  pcs constraint ...   id=...".
CONSTRAINT = re.compile(r"^  pcs constraint ")
CONSTRAINT_TOKENS = re.compile(r"(?P<coloc>-INFINITY)|(?P<off>kind=Optional|id=\S+$)")

# Lines of the order arrows, between the backend and the other groups:
# their first character is the Mandatory order.
ARROW = re.compile(r"^( +)([│▼])")


ANSI = re.compile(r"\x1b\[[0-9;]*m")


def paint(text, code):
    return "\x1b[%sm%s\x1b[0m" % (code, text)


class CallbackModule(CallbackBase):
    CALLBACK_VERSION = 2.0
    CALLBACK_TYPE = "notification"
    CALLBACK_NAME = "ha_engine_demo"
    CALLBACK_NEEDS_ENABLED = False

    def __init__(self, *args, **kwargs):
        super(CallbackModule, self).__init__(*args, **kwargs)
        # Read by the demo tasks: skip the plain output of the screen.
        os.environ["HA_ENGINE_DEMO_COLOR"] = "1"

    def v2_runner_on_ok(self, result):
        screen = result._result.get("ansible_facts", {}).get(FACT)
        if not isinstance(screen, dict) or not screen.get("text"):
            return
        text = screen["text"]
        colors = ansible_color.ANSIBLE_COLOR and not os.environ.get("NO_COLOR")
        if colors:
            chain = screen.get("chain")
            if not isinstance(chain, bool):
                chain = str(chain).strip().lower() in ("true", "yes", "1")
            text = self._colorize(text, set(screen.get("hot") or []), chain)
        # Framed, to stand out from the task logs: a banner with the title
        # of the screen, then a closing rule, the width of the terminal.
        text = text.strip("\n")
        longest = max(len(ANSI.sub("", line)) for line in text.split("\n"))
        width = max(40, longest, min(getattr(self._display, "columns", 80) or 80, 160))
        top = "━━━ ha_engine demo ┃ %s " % (screen.get("title") or "status")
        top = top + "━" * max(3, width - len(top))
        bottom = "━" * width
        if colors:
            top, bottom = paint(top, BOLD), paint(bottom, BOLD)
        self._display.display("\n".join(["", top, "", text, "", bottom, ""]))

    @staticmethod
    def _colorize(text, hot, chain):
        def token(m):
            if m.group("mark"):
                return paint(m.group(0), HOT)
            if m.group("warn"):
                return paint(m.group(0), HOT)
            if m.group("unit"):
                return paint(m.group(0), HOT) if m.group("name") in hot else m.group(0)
            if m.group("on"):
                return paint(m.group(0), OK)
            if m.group("off") or m.group("optional"):
                return paint(m.group(0), OFF)
            if m.group("coloc"):
                return paint(m.group(0), COLOC)
            if m.group("title"):
                return paint(m.group(0), BOLD)
            return m.group(0)

        lines = []
        for line in text.split("\n"):
            arrow = ARROW.match(line) if chain else None
            if CONSTRAINT.match(line):
                # Group names here, never hot: hae-demo-report is a unit too.
                line = CONSTRAINT_TOKENS.sub(
                    lambda m: paint(m.group(0), COLOC if m.group("coloc") else OFF), line)
            elif "┌─ " in line:
                # Top borders hold the group titles only; a title can be
                # a unit name too (hae-demo-report): bold, never hot.
                line = TITLE.sub(lambda m: m.group(1) + paint(m.group(2), BOLD), line)
            elif arrow and ("start_after" in line or "Mandatory" in line or "▼" in line):
                # The first character of the arrow lines is the Mandatory
                # order, hot when it carried the restart.
                head = arrow.group(1) + paint(arrow.group(2), HOT)
                rest = line[arrow.end():].replace("Mandatory", "\x00")
                line = head + TOKENS.sub(token, rest).replace("\x00", paint("Mandatory", HOT))
            else:
                line = TOKENS.sub(token, line)
            lines.append(line)
        return "\n".join(lines)
