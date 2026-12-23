# Notification setup help

The `.html` files are goldens of the three partials of help with turning notifications on (browser
settings, system settings and install instructions): the HTML expected for each of ten user agents. An
empty file is a part of the help left out for that browser. `platforms.json` holds those user agents,
the platform of each, and the address the pages are written for.

`../notification-help.test.tsx` renders the help for each of those platforms and reads it against
them. The Worker reads the platform from the user agent, which
`apps/worker/test/user-agent.test.ts` checks against recorded answers for 385 user agents, five of these
ten among them.
