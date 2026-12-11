# Minimize conceptual complexity

Give coding agents a standing instruction to reconsider the design before
adding another flag, special case or coordination step.

```sh
axm install @craigsmitham/rules/minimize-conceptual-complexity
```

With instruction management enabled, look for “Minimize conceptual complexity”
in the managed Rules section of the workspace instructions. No invocation
is needed.

Try asking “Add a third import format that uses the existing validation
policy.” Look for a design where changing that policy still takes one edit.
A format with different safety requirements may need its own check.

The rule works on its own. The
[software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
adds seven skills for focused maintenance work. The
[SDLC pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/sdlc)
adds lifecycle knowledge and skills for testing and delivery.
