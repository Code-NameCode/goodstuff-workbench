# Production readiness checkpoint

## Changes

- Reduce Git status polling on mobile and suspend it in hidden windows.
- Share concurrent account checks and guard against stale verification results.
- Reject dangling symbolic links in project path validation.
- Add a host status report in Settings → Runtime.
- Inspect local project frameworks and script names before adding a project.
- Display token usage and reported cost for new Pi responses when available.
- Update Android pairing instructions.

## Verification

The full automated suite passed outside the restricted sandbox with 135 passing and 2 skipped tests. Two Git integration tests failed inside the sandbox and passed with normal filesystem permissions. Production frontend builds, Android debug assembly and the Windows NSIS installer build passed. The mobile navigation browser check passed.

Windows remains unsigned and Android uses debug signing. Physical Android installation, clean Windows installation, live provider interoperability and a comprehensive visual accessibility audit remain unverified. Usage coverage currently applies to Pi responses with provider usage data.
