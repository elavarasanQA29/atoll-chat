# Security policy

## Reporting a vulnerability

If you've found a security hole in Atoll, please report it privately. Don't put it in an issue or a
pull request: everyone can read those, and every running copy would be open to it until its owner
updates.

Instead, use
[Report a vulnerability](https://github.com/elavarasanQA29/atoll-chat/security/advisories/new),
GitHub's form for private reports, which only you and the maintainers can read. Say what you found,
which release or commit it's in, how to reproduce it, and what someone could do with it.

The reply comes on the report, and you're welcome to work on the fix there. Once the fix is out, an
advisory is published that credits you, unless you'd rather not be named. Until then, please keep it
private.

## Before you report

- Test on an Atoll of your own, never on someone else's: deploy one, or run one on your computer, as
  [Run locally](README.md#run-locally) says.
- The self-hosting guide's [security notes](docs/self-hosting.md#security-notes) describe what Atoll
  does on purpose, such as the sign-in links administrators can make for anyone. What they describe
  isn't a vulnerability, though a way around it is.
- A hole in Cloudflare's platform itself, rather than in Atoll, goes to
  [Cloudflare](https://www.cloudflare.com/disclosure/).

## Supported versions

Fixes come in a new release of Atoll, which a copy takes with the pull request its Update Atoll
workflow opens ([Updating](docs/self-hosting.md#updating)), so keep yours on the newest release. A
copy that runs a beta gets the fix with the next beta or release.
