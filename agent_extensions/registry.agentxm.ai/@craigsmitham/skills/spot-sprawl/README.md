# Spot Sprawl

Find avoidable maintenance work and compare ways to reduce it. The assessment
ranks opportunities by the upkeep they would save while preserving the behavior
people rely on.

```sh
axm install @craigsmitham/skills/spot-sprawl
```

Try “$spot-sprawl where could we spend less time maintaining our build pipeline?”
One step might exist only for a retired artifact. Another might do work the
installed build tool already handles. Two similar release jobs might warrant
separate ownership because their approval rules change independently.

If you installed the previous skill directly from the registry, migrate that
installation to use the new name.

```sh
axm migrate @craigsmitham/skills/spot-spew
```
