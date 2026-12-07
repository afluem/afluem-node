# Security policy

Report a vulnerability privately: open this repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue. Include the package version, the runtime and its version and the steps to reproduce.

A vulnerability in the Afluem instance itself follows [Afluem's security policy](https://github.com/afluem/afluem/security/policy).

Only the latest release receives fixes.

Verify a release with:

```sh
npm audit signatures
```

## Scope

- The API key reaching anything but the `Authorization` header of a request to the configured base URL: logs, errors, the client's string form, another host.
- The webhook helper accepting a request the endpoint's secret did not sign or a timestamp more than 5 minutes off, or comparing signatures in variable time.
- A retry that queues a message twice.

Where the key and the webhook secret are stored, and the replay of a verified webhook inside the 5-minute window (deduplicate on `webhook-id`), are the application's responsibility.
