# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- whether the cloud connection, the local datalogger connection or both are
  configured;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove passwords, session cookies, serial numbers
  and IP addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes, in
particular the handling of the LuxPower account credentials (stored by Gladys
as a secret, sent only to the configured LuxPower server, never logged) and of
the commands sent to the inverter.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
the LuxPower cloud portal, the inverters and their datalogger firmware. The
local datalogger protocol (TCP port 8000) has no authentication by design:
keep the datalogger on a trusted network.
