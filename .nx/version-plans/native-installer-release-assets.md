---
__default__: patch
---

The shell and PowerShell installers retry a failed release asset download up to three times and refuse a checksum manifest that contains any malformed entry. The PowerShell installer now accepts exactly the manifests the shell installer accepts: it refuses uppercase digests, artifact names that differ only in case, a byte-order mark, and line endings other than LF or CRLF.
